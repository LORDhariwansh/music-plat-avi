import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { isValidInternationalPhone, safeJsonParse } from "@/lib/utils";
import { dispatchNotification } from "@/lib/providers/notifications";
import { logAudit } from "@/lib/security/audit";

const AppSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phoneE164: z.string().min(7),
  countryCode: z.string().length(2),
  timezone: z.string().min(2),
  photoFileId: z.string().optional(),
  introVideoUrl: z.string().url().optional().or(z.literal("")),
  instruments: z.array(z.string()).min(1),
  genres: z.array(z.string()).min(1),
  experienceYears: z.number().int().min(0).max(70),
  certificationsSummary: z.string().min(3).max(1000),
  languages: z.array(z.string()).min(1),
  portfolioLinks: z.array(z.string()).default([]),
  preferredFormat: z.enum(["private", "group", "both"]).default("both"),
  expectedHourlyRateUsd: z.number().min(5).max(500),
  currency: z.string().length(3).default("USD"),
  bio: z.string().min(20).max(2000),
  qualificationFileId: z.string().optional(),
  qualificationFileName: z.string().optional(),
});

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;
  const db = getDb();
  const app = db
    .prepare("SELECT * FROM teacher_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1")
    .get(auth.user.id) as Record<string, unknown> | undefined;

  if (!app) return NextResponse.json({ application: null, interview: null });

  const interview = db
    .prepare("SELECT * FROM teacher_interviews WHERE application_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(String(app.id));

  return NextResponse.json({
    application: {
      ...app,
      instruments: safeJsonParse<string[]>(String(app.instruments), []),
      genres: safeJsonParse<string[]>(String(app.genres), []),
      languages: safeJsonParse<string[]>(String(app.languages), []),
      portfolio_links: safeJsonParse<string[]>(String(app.portfolio_links), []),
    },
    interview: interview || null,
  });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = AppSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Incomplete application fields" },
      { status: 400 }
    );
  }
  const d = parsed.data;
  if (!isValidInternationalPhone(d.phoneE164)) {
    return NextResponse.json(
      { error: "Phone must use international E.164 format (e.g. +4930901820)" },
      { status: 400 }
    );
  }

  const db = getDb();
  const appId = newId("app");
  const rateCents = Math.round(d.expectedHourlyRateUsd * 100);

  db.prepare(`
    INSERT INTO teacher_applications (
      id, user_id, status, full_name, email, phone_e164, country_code, timezone,
      photo_file_id, intro_video_url, instruments, genres, experience_years,
      certifications_summary, languages, portfolio_links, preferred_format,
      expected_hourly_rate_cents, currency, bio
    ) VALUES (?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    appId,
    auth.user.id,
    d.fullName,
    d.email.toLowerCase(),
    d.phoneE164.replace(/[\s\-()]/g, ""),
    d.countryCode.toUpperCase(),
    d.timezone,
    d.photoFileId || null,
    d.introVideoUrl || null,
    JSON.stringify(d.instruments),
    JSON.stringify(d.genres),
    d.experienceYears,
    d.certificationsSummary,
    JSON.stringify(d.languages),
    JSON.stringify(d.portfolioLinks.filter(Boolean)),
    d.preferredFormat,
    rateCents,
    d.currency.toUpperCase(),
    d.bio
  );

  // Create qualification document record
  db.prepare(`
    INSERT INTO teacher_qualifications (
      id, teacher_user_id, application_id, title, institution, document_storage_key, document_original_name, verified_status
    ) VALUES (?, ?, ?, ?, 'Applicant submitted', ?, ?, 'pending')
  `).run(
    newId("qual"),
    auth.user.id,
    appId,
    d.certificationsSummary.slice(0, 120),
    d.qualificationFileId || null,
    d.qualificationFileName || null
  );

  // Promote student → teacher_applicant (never directly to published teacher!)
  if (auth.user.role === "student") {
    db.prepare("UPDATE users SET role = 'teacher_applicant', updated_at = datetime('now') WHERE id = ?").run(auth.user.id);
  }

  // Notify admins
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all() as { id: string }[];
  for (const adm of admins) {
    dispatchNotification({
      userId: adm.id,
      category: "application",
      title: "New teacher application submitted",
      body: `${d.fullName} applied to teach ${d.instruments.join(", ")}.`,
      linkUrl: "/admin?tab=applications",
    }).catch(() => {});
  }

  logAudit({
    actorId: auth.user.id,
    actorRole: auth.user.role,
    action: "teacher.application_submitted",
    entityType: "teacher_application",
    entityId: appId,
    metadata: { instruments: d.instruments, country: d.countryCode },
  });

  return NextResponse.json({ id: appId, status: "submitted" }, { status: 201 });
}
