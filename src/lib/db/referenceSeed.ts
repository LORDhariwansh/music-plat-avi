import type { DatabaseSync } from "node:sqlite";
import { GENRE_CATALOG, INSTRUMENT_CATALOG, LANGUAGE_OPTIONS } from "@/lib/config/brand";

/**
 * Seeds ONLY essential, non-PII reference catalogs and the default global policy row.
 * Safe and idempotent across development, staging, and production.
 * Never inserts dummy users, teachers, bookings, payments, or reviews.
 */
export function seedReferenceCatalogs(db: DatabaseSync): void {
  const insertInstrument = db.prepare(
    `INSERT OR IGNORE INTO instruments (id, name, category, chord_engine_support, icon_key) VALUES (?, ?, ?, ?, ?)`
  );
  for (const inst of INSTRUMENT_CATALOG) {
    insertInstrument.run(inst.id, inst.name, inst.category, inst.support, inst.id);
  }

  const insertGenre = db.prepare(
    `INSERT OR IGNORE INTO music_genres (id, name) VALUES (?, ?)`
  );
  for (const g of GENRE_CATALOG) {
    insertGenre.run(g.toLowerCase().replace(/[^a-z0-9]+/g, "-"), g);
  }

  const insertLang = db.prepare(
    `INSERT OR IGNORE INTO languages (code, name, native_name, is_ui_supported) VALUES (?, ?, ?, ?)`
  );
  const uiSupported = new Set(["en", "es", "de", "ja", "hi"]);
  for (const l of LANGUAGE_OPTIONS) {
    insertLang.run(l.code, l.name, l.nativeName, uiSupported.has(l.code) ? 1 : 0);
  }

  const insertCurrency = db.prepare(
    `INSERT OR IGNORE INTO currencies (code, symbol, name, fx_rate_to_usd, tax_label, default_tax_pct, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)`
  );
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
  for (const c of currencies) insertCurrency.run(...c);

  db.prepare(`
    INSERT OR IGNORE INTO demo_policies (
      id, trial_window_days, free_demo_limit, platform_commission_pct,
      enforce_identity_fingerprint, default_currency, max_global_group_size,
      allow_recording_by_default
    ) VALUES ('global', 3, 1, 18.0, 1, 'USD', 25, 0)
  `).run();
}
