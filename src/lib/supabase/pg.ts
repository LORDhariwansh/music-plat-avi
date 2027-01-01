import { Pool, type PoolConfig } from "pg";

function isLocalHost(connStr: string): boolean {
  try {
    const parsed = new URL(connStr);
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1"
    );
  } catch {
    return false;
  }
}

export function getPgPooledConnectionString(): string | null {
  const value =
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    null;
  return value && value.trim() ? value.trim() : null;
}

export function getPgDirectConnectionString(): string | null {
  const value =
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    null;
  return value && value.trim() ? value.trim() : null;
}

export function buildPgConfig(connectionString: string, max = 10): PoolConfig {
  const local = isLocalHost(connectionString);
  let normalizedUrl = connectionString;
  if (!local) {
    try {
      const parsed = new URL(connectionString);
      parsed.searchParams.delete("sslmode");
      normalizedUrl = parsed.toString();
    } catch {
      normalizedUrl = connectionString;
    }
  }
  return {
    connectionString: normalizedUrl,
    max,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ssl: local ? undefined : { rejectUnauthorized: false },
  };
}

let cachedPool: Pool | null = null;
let cachedPoolKey: string | null = null;

/**
 * Lazy server-only PostgreSQL pool targeting Supabase's pooled connection string
 * (POSTGRES_URL / DATABASE_URL). Do not wrap in a Proxy.
 */
export function getPgPool(): Pool {
  if (typeof window !== "undefined") {
    throw new Error("getPgPool() cannot be called in the browser.");
  }

  const connectionString = getPgPooledConnectionString();
  if (!connectionString) {
    throw new Error(
      "PostgreSQL is not configured. Set POSTGRES_URL or DATABASE_URL in .env.local."
    );
  }

  if (cachedPool && cachedPoolKey === connectionString) {
    return cachedPool;
  }

  cachedPool = new Pool(buildPgConfig(connectionString, 10));
  cachedPoolKey = connectionString;
  return cachedPool;
}
