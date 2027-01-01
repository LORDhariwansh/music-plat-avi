import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import {
  attachSessionCookie,
  createSessionForUser,
  getClientIp,
  verifyPassword,
} from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rateLimit";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many login attempts. Please wait a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
  }

  const db = getDb();
  const user = db
    .prepare(`
      SELECT id, email, password_hash, full_name, role, country_code, timezone,
             preferred_locale, preferred_currency, onboarding_completed, is_suspended, deleted_at
      FROM users WHERE email = ?
    `)
    .get(parsed.data.email.trim().toLowerCase()) as
    | {
        id: string;
        email: string;
        password_hash: string | null;
        full_name: string;
        role: string;
        country_code: string;
        timezone: string;
        preferred_locale: string;
        preferred_currency: string;
        onboarding_completed: number;
        is_suspended: number;
        deleted_at: string | null;
      }
    | undefined;

  if (!user || user.deleted_at || !verifyPassword(parsed.data.password, user.password_hash)) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  if (user.is_suspended) {
    return NextResponse.json({ error: "This account is suspended. Contact support." }, { status: 403 });
  }

  const { rawToken, expiresAt } = createSessionForUser(user.id, {
    userAgent: req.headers.get("user-agent"),
    ip,
  });

  const res = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      country_code: user.country_code,
      timezone: user.timezone,
      preferred_locale: user.preferred_locale,
      preferred_currency: user.preferred_currency,
      onboarding_completed: user.onboarding_completed,
    },
  });

  return attachSessionCookie(res, rawToken, expiresAt, req);
}
