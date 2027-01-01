import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb, newId } from "@/lib/db/client";

export type UserRole = "student" | "teacher_applicant" | "teacher" | "admin";

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  country_code: string;
  timezone: string;
  preferred_locale: string;
  preferred_currency: string;
  phone_e164: string | null;
  onboarding_completed: number;
  is_suspended: number;
  avatar_url: string | null;
}

export const SESSION_COOKIE_NAME = "tb_session";
const SESSION_TTL_DAYS = 14;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt:")) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashIdentifier(raw: string): string {
  const salt = process.env.IDENTITY_HASH_SALT || "tunebridge-dev-salt-v1";
  return crypto.createHash("sha256").update(`${salt}:${raw}`).digest("hex");
}

function hashSessionToken(token: string): string {
  const secret = process.env.SESSION_SECRET || "tunebridge-dev-session-secret";
  return crypto.createHmac("sha256", secret).update(token).digest("hex");
}

export function createSessionForUser(
  userId: string,
  meta?: { userAgent?: string | null; ip?: string | null }
): { rawToken: string; expiresAt: string } {
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  db.prepare(`
    INSERT INTO sessions (id, token_hash, user_id, user_agent, ip_hash, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    newId("ses"),
    tokenHash,
    userId,
    meta?.userAgent?.slice(0, 240) || null,
    meta?.ip ? hashIdentifier(meta.ip) : null,
    expiresAt
  );

  return { rawToken, expiresAt };
}

function shouldUseSecureCookie(): boolean {
  if (process.env.FORCE_SECURE_COOKIE === "true") return true;
  if (process.env.FORCE_SECURE_COOKIE === "false") return false;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  if (appUrl.startsWith("https://")) return true;
  return process.env.NODE_ENV === "production" && appUrl !== "" && !appUrl.includes("localhost") && !appUrl.includes("127.0.0.1");
}

export function attachSessionCookie(
  res: NextResponse,
  rawToken: string,
  expiresAt: string
): NextResponse {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    expires: new Date(expiresAt),
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: 0,
  });
  return res;
}

export function destroySessionByToken(rawToken: string | undefined): void {
  if (!rawToken) return;
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(
    hashSessionToken(rawToken)
  );
}

export async function getSessionUser(req?: Request): Promise<SessionUser | null> {
  let token: string | undefined;
  if (req) {
    const cookieHeader = req.headers.get("cookie") || "";
    const match = cookieHeader
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${SESSION_COOKIE_NAME}=`));
    if (match) token = decodeURIComponent(match.split("=").slice(1).join("="));
  } else {
    const store = await cookies();
    token = store.get(SESSION_COOKIE_NAME)?.value;
  }
  if (!token) return null;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT u.id, u.email, u.full_name, u.role, u.country_code, u.timezone,
             u.preferred_locale, u.preferred_currency, u.phone_e164,
             u.onboarding_completed, u.is_suspended, u.avatar_url,
             s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND u.deleted_at IS NULL
    `)
    .get(hashSessionToken(token)) as
    | (SessionUser & { expires_at: string })
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    destroySessionByToken(token);
    return null;
  }
  if (row.is_suspended) return null;
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    country_code: row.country_code,
    timezone: row.timezone,
    preferred_locale: row.preferred_locale,
    preferred_currency: row.preferred_currency,
    phone_e164: row.phone_e164,
    onboarding_completed: row.onboarding_completed,
    is_suspended: row.is_suspended,
    avatar_url: row.avatar_url,
  };
}

export async function requireApiUser(
  req: Request,
  allowedRoles?: UserRole[]
): Promise<{ user: SessionUser } | { response: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user) {
    return {
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      response: NextResponse.json({ error: "Forbidden for current role" }, { status: 403 }),
    };
  }
  return { user };
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

export function isDevDemoAccountsEnabled(): boolean {
  if (process.env.ENABLE_DEV_DEMO_ACCOUNTS === "false") return false;
  return process.env.NODE_ENV !== "production" || process.env.ENABLE_DEV_DEMO_ACCOUNTS === "true";
}
