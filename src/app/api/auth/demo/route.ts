import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import {
  attachSessionCookie,
  createSessionForUser,
  getClientIp,
  isDevDemoAccountsEnabled,
} from "@/lib/auth/session";

const ALLOWED_DEMO_EMAILS = new Set([
  "maya@example.com",
  "kenji@example.com",
  "marcus.cole@tunebridge.io",
  "elena.rossi@tunebridge.io",
  "admin@tunebridge.io",
  "lukas.berger@example.com",
]);

const DemoSchema = z.object({
  email: z.string().email(),
});

export async function POST(req: Request) {
  if (!isDevDemoAccountsEnabled()) {
    return NextResponse.json(
      { error: "Development demo accounts are disabled in this environment." },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => null);
  const parsed = DemoSchema.safeParse(body);
  if (!parsed.success || !ALLOWED_DEMO_EMAILS.has(parsed.data.email.toLowerCase())) {
    return NextResponse.json({ error: "Unknown demo account" }, { status: 400 });
  }

  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, email, full_name, role, country_code, timezone, preferred_locale, preferred_currency, onboarding_completed
       FROM users WHERE email = ?`
    )
    .get(parsed.data.email.toLowerCase()) as Record<string, unknown> | undefined;

  if (!user) {
    return NextResponse.json({ error: "Seed account missing — run npm run db:seed" }, { status: 404 });
  }

  const { rawToken, expiresAt } = createSessionForUser(String(user.id), {
    userAgent: req.headers.get("user-agent"),
    ip: getClientIp(req),
  });

  const res = NextResponse.json({ user, mode: "development_demo_session" });
  return attachSessionCookie(res, rawToken, expiresAt);
}
