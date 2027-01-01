import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import {
  attachSessionCookie,
  createSessionForUser,
  getClientIp,
  hashIdentifier,
  hashPassword,
} from "@/lib/auth/session";
import { ensureTrialRecord, getDemoPolicy } from "@/lib/services/demoPolicy";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { logAudit } from "@/lib/security/audit";
import { dispatchNotification } from "@/lib/providers/notifications";
import { isValidInternationalPhone, normalizeEmailForAbuseCheck } from "@/lib/utils";

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  fullName: z.string().min(2).max(120),
  role: z.enum(["student", "teacher_applicant"]).default("student"),
  countryCode: z.string().length(2).default("US"),
  timezone: z.string().min(2).max(64).default("UTC"),
  preferredCurrency: z.string().length(3).default("USD"),
  preferredLocale: z.string().min(2).max(8).default("en"),
  phoneE164: z.string().optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many registration attempts. Try again shortly." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (data.phoneE164 && !isValidInternationalPhone(data.phoneE164)) {
    return NextResponse.json(
      { error: "Phone number must use international E.164 format (e.g. +14155550123)" },
      { status: 400 }
    );
  }

  const db = getDb();
  const cleanEmail = data.email.trim().toLowerCase();
  const normEmail = normalizeEmailForAbuseCheck(cleanEmail);

  const existing = db
    .prepare("SELECT id FROM users WHERE email = ? OR normalized_email = ?")
    .get(cleanEmail, normEmail);
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const userId = newId("usr");
  const pwHash = hashPassword(data.password);
  const phoneClean = data.phoneE164?.replace(/[\s\-()]/g, "") || null;
  const phoneHash = phoneClean ? hashIdentifier(phoneClean) : null;

  db.prepare(`
    INSERT INTO users (
      id, email, normalized_email, password_hash, full_name, phone_e164, phone_hash,
      country_code, timezone, preferred_locale, preferred_currency, role, onboarding_completed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    userId,
    cleanEmail,
    normEmail,
    pwHash,
    data.fullName.trim(),
    phoneClean,
    phoneHash,
    data.countryCode.toUpperCase(),
    data.timezone,
    data.preferredLocale,
    data.preferredCurrency.toUpperCase(),
    data.role
  );

  if (data.role === "student") {
    db.prepare(`
      INSERT INTO student_profiles (user_id) VALUES (?)
    `).run(userId);
    const policy = getDemoPolicy(db);
    ensureTrialRecord(db, userId, policy, hashIdentifier(ip));
  }

  logAudit({
    actorId: userId,
    actorRole: data.role,
    action: "user.registered",
    entityType: "user",
    entityId: userId,
    metadata: { role: data.role, country: data.countryCode },
    ip,
  });

  dispatchNotification({
    userId,
    category: "system",
    title: data.role === "teacher_applicant" ? "Welcome to teacher onboarding" : "Welcome! Your introductory trial is active",
    body:
      data.role === "teacher_applicant"
        ? "Complete and submit your teacher application to schedule your live audition interview."
        : "Your 3-day introductory trial window is now open with 1 free demo lesson.",
    linkUrl: data.role === "teacher_applicant" ? "/apply-teacher" : "/onboarding",
    emailTo: cleanEmail,
  }).catch(() => {});

  const { rawToken, expiresAt } = createSessionForUser(userId, {
    userAgent: req.headers.get("user-agent"),
    ip,
  });

  const res = NextResponse.json(
    {
      user: {
        id: userId,
        email: cleanEmail,
        full_name: data.fullName.trim(),
        role: data.role,
        country_code: data.countryCode.toUpperCase(),
        timezone: data.timezone,
        preferred_locale: data.preferredLocale,
        preferred_currency: data.preferredCurrency.toUpperCase(),
        onboarding_completed: 0,
      },
    },
    { status: 201 }
  );

  return attachSessionCookie(res, rawToken, expiresAt, req);
}
