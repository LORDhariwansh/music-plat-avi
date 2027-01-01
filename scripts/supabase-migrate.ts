import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { GENRE_CATALOG, INSTRUMENT_CATALOG, LANGUAGE_OPTIONS } from "../src/lib/config/brand";
import { buildPgConfig, getPgDirectConnectionString } from "../src/lib/supabase/pg";
import {
  getSupabaseAdmin,
  getSupabaseConfig,
  getSupabasePublicClient,
} from "../src/lib/supabase/server";
import { ensureStorageBuckets } from "../src/lib/supabase/storage";

function loadEnvFile(filename: string): void {
  const fullPath = path.join(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

async function applyMigrations(client: Client): Promise<string[]> {
  await client.query("CREATE SCHEMA IF NOT EXISTS private;");
  await client.query(`
    CREATE TABLE IF NOT EXISTS private.schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const migDir = path.join(process.cwd(), "supabase", "migrations");
  const files = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const { rows: appliedRows } = await client.query<{ version: string }>(
    "SELECT version FROM private.schema_migrations"
  );
  const applied = new Set(appliedRows.map((r) => r.version));
  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`[skip] ${file} (already applied)`);
      continue;
    }
    const sql = fs.readFileSync(path.join(migDir, file), "utf8");
    console.log(`[apply] ${file} ...`);
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(
        "INSERT INTO private.schema_migrations (version) VALUES ($1)",
        [file]
      );
      await client.query("COMMIT");
      newlyApplied.push(file);
      console.log(`[ok] ${file}`);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }

  return newlyApplied;
}

async function seedReferenceCatalogs(client: Client): Promise<void> {
  await client.query("BEGIN");
  try {
    for (const inst of INSTRUMENT_CATALOG) {
      await client.query(
        `INSERT INTO public.instruments (id, name, category, chord_engine_support, icon_key)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [inst.id, inst.name, inst.category, inst.support, inst.id]
      );
    }

    for (const g of GENRE_CATALOG) {
      const id = g.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      await client.query(
        `INSERT INTO public.music_genres (id, name)
         VALUES ($1, $2)
         ON CONFLICT (id) DO NOTHING`,
        [id, g]
      );
    }

    const uiSupported = new Set(["en", "es", "de", "ja", "hi"]);
    for (const l of LANGUAGE_OPTIONS) {
      await client.query(
        `INSERT INTO public.languages (code, name, native_name, is_ui_supported)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO NOTHING`,
        [l.code, l.name, l.nativeName, uiSupported.has(l.code)]
      );
    }

    const currencies: [string, string, string, number, string, number][] = [
      ["USD", "$", "US Dollar", 1.0, "Sales Tax", 0],
      ["EUR", "€", "Euro", 0.92, "VAT", 19],
      ["GBP", "£", "British Pound", 0.79, "VAT", 20],
      ["JPY", "¥", "Japanese Yen", 154.0, "Consumption Tax", 10],
      ["CAD", "CA$", "Canadian Dollar", 1.38, "GST/HST", 5],
      ["AUD", "A$", "Australian Dollar", 1.53, "GST", 10],
      ["BRL", "R$", "Brazilian Real", 5.75, "ISS", 5],
      ["INR", "₹", "Indian Rupee", 84.2, "GST", 18],
      ["SGD", "S$", "Singapore Dollar", 1.34, "GST", 9],
    ];
    for (const c of currencies) {
      await client.query(
        `INSERT INTO public.currencies (code, symbol, name, fx_rate_to_usd, tax_label, default_tax_pct, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)
         ON CONFLICT (code) DO NOTHING`,
        c
      );
    }

    await client.query(
      `INSERT INTO public.demo_policies (id, default_currency)
       VALUES ('global', 'USD')
       ON CONFLICT (id) DO NOTHING`
    );

    await client.query("COMMIT");
    console.log("[ok] Reference catalogs and global demo policy seeded (idempotent).");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

async function verifyDatabaseAndApi(client: Client): Promise<void> {
  const { rows: tableRows } = await client.query<{
    tablename: string;
    rowsecurity: boolean;
  }>(
    `SELECT tablename, rowsecurity
     FROM pg_tables
     WHERE schemaname = 'public'
     ORDER BY tablename`
  );

  const tablesWithoutRls = tableRows.filter((r) => !r.rowsecurity);
  console.log(`[check] Public tables: ${tableRows.length}`);
  console.log(`[check] Tables missing RLS: ${tablesWithoutRls.length}`);
  if (tablesWithoutRls.length > 0) {
    throw new Error(
      `RLS not enabled on: ${tablesWithoutRls.map((t) => t.tablename).join(", ")}`
    );
  }

  const { rows: secDefRows } = await client.query<{ proname: string }>(
    `SELECT p.proname
     FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prosecdef = TRUE`
  );
  console.log(`[check] SECURITY DEFINER functions in public: ${secDefRows.length}`);
  if (secDefRows.length > 0) {
    throw new Error(
      `Unexpected SECURITY DEFINER functions in public: ${secDefRows.map((r) => r.proname).join(", ")}`
    );
  }

  const { rows: counts } = await client.query<{
    instruments: string;
    genres: string;
    languages: string;
    currencies: string;
  }>(`
    SELECT
      (SELECT COUNT(*) FROM public.instruments) AS instruments,
      (SELECT COUNT(*) FROM public.music_genres) AS genres,
      (SELECT COUNT(*) FROM public.languages) AS languages,
      (SELECT COUNT(*) FROM public.currencies) AS currencies
  `);
  console.log("[check] Catalog counts:", counts[0]);

  const cfg = getSupabaseConfig();
  if (cfg.url && cfg.serviceRoleKey) {
    const admin = getSupabaseAdmin();
    const { count, error } = await admin
      .from("instruments")
      .select("id", { count: "exact", head: true });
    if (error) {
      throw new Error(`Admin Data API query failed: ${error.message}`);
    }
    console.log(`[check] Supabase service_role Data API instruments count: ${count}`);

    const buckets = await ensureStorageBuckets();
    console.log(
      `[check] Storage buckets ready: private=${buckets.privateBucket}, public=${buckets.publicBucket}, created=[${buckets.created.join(",")}]`
    );
  }

  if (cfg.url && cfg.publicKey) {
    const pub = getSupabasePublicClient();
    const { count: pubInstCount, error: pubInstErr } = await pub
      .from("instruments")
      .select("id", { count: "exact", head: true });
    if (pubInstErr) {
      throw new Error(`Anon read on public catalog failed: ${pubInstErr.message}`);
    }
    console.log(`[check] Anon Data API instruments read ok (count=${pubInstCount})`);

    const { error: usersErr } = await pub.from("users").select("id").limit(1);
    const { error: paymentsErr } = await pub.from("payments").select("id").limit(1);
    if (!usersErr) {
      throw new Error("SECURITY FAILURE: anon key could query public.users!");
    }
    if (!paymentsErr) {
      throw new Error("SECURITY FAILURE: anon key could query public.payments!");
    }
    console.log("[check] Anon Data API denied on sensitive tables (users, payments).");
  }
}

async function main(): Promise<void> {
  loadEnvFile(".env.local");
  loadEnvFile(".env");

  const connStr = getPgDirectConnectionString();
  if (!connStr) {
    throw new Error(
      "Missing POSTGRES_URL_NON_POOLING / DATABASE_URL / POSTGRES_URL in .env.local"
    );
  }

  const client = new Client(buildPgConfig(connStr, 1));
  await client.connect();
  try {
    const versionRes = await client.query<{ version: string }>("SELECT version()");
    console.log(`[connected] ${versionRes.rows[0].version.split(",")[0]}`);
    await applyMigrations(client);
    await seedReferenceCatalogs(client);
    await verifyDatabaseAndApi(client);
    console.log("[done] Supabase migration, seeding, storage, and security checks passed.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("[error]", err instanceof Error ? err.message : err);
  process.exit(1);
});
