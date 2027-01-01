import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface SupabaseEnvConfig {
  url: string | null;
  publicKey: string | null;
  serviceRoleKey: string | null;
  privateBucket: string;
  publicBucket: string;
}

export function getSupabaseConfig(): SupabaseEnvConfig {
  const url =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    null;

  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    null;

  const serviceRoleKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    null;

  return {
    url: url && url.trim() ? url.trim() : null,
    publicKey: publicKey && publicKey.trim() ? publicKey.trim() : null,
    serviceRoleKey:
      serviceRoleKey && serviceRoleKey.trim() ? serviceRoleKey.trim() : null,
    privateBucket:
      process.env.SUPABASE_PRIVATE_BUCKET?.trim() || "tunebridge-private",
    publicBucket:
      process.env.SUPABASE_PUBLIC_BUCKET?.trim() || "tunebridge-public",
  };
}

export function isSupabaseConfigured(): boolean {
  const cfg = getSupabaseConfig();
  return Boolean(cfg.url && cfg.serviceRoleKey);
}

let cachedAdmin: SupabaseClient | null = null;
let cachedAdminKey: string | null = null;

/**
 * Server-only Supabase admin client using the service_role / secret key.
 * NEVER import or call this from Client Components.
 *
 * TuneBridge uses custom server-side session auth (users + sessions with scrypt),
 * so privileged DB and Storage operations execute strictly on the server via
 * this client while direct anon/authenticated Data API access is default-deny.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdmin() cannot be called in the browser.");
  }

  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.serviceRoleKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) in .env.local."
    );
  }

  const cacheKey = `${cfg.url}:${cfg.serviceRoleKey.slice(-8)}`;
  if (cachedAdmin && cachedAdminKey === cacheKey) {
    return cachedAdmin;
  }

  cachedAdmin = createClient(cfg.url, cfg.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  cachedAdminKey = cacheKey;
  return cachedAdmin;
}

let cachedPublic: SupabaseClient | null = null;
let cachedPublicKey: string | null = null;

/**
 * Public Supabase client using the publishable / anon key.
 * Only permitted to read non-PII reference catalogs under RLS.
 */
export function getSupabasePublicClient(): SupabaseClient {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.publicKey) {
    throw new Error(
      "Supabase public client is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
    );
  }

  const cacheKey = `${cfg.url}:${cfg.publicKey.slice(-8)}`;
  if (cachedPublic && cachedPublicKey === cacheKey) {
    return cachedPublic;
  }

  cachedPublic = createClient(cfg.url, cfg.publicKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  cachedPublicKey = cacheKey;
  return cachedPublic;
}
