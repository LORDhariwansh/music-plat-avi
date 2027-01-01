import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

const ProfileSchema = z.object({
  headline: z.string().min(5).max(160),
  bio: z.string().min(10).max(2000),
  hourlyRateMajor: z.number().min(5).max(10000),
  demoPriceMajor: z.number().min(0).max(5000),
  maxGroupSize: z.number().int().min(2).max(25),
  teachingFormat: z.enum(["private", "group", "both"]),
  timezone: z.string().min(2),
});

export async function PATCH(req: Request) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = ProfileSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid profile values" }, { status: 400 });

  const db = getDb();
  const d = parsed.data;
  db.prepare(`
    UPDATE teacher_profiles
    SET headline = ?, bio = ?, hourly_rate_cents = ?, demo_price_cents = ?,
        max_group_size = ?, teaching_format = ?, timezone = ?, updated_at = datetime('now')
    WHERE user_id = ?
  `).run(
    d.headline,
    d.bio,
    Math.round(d.hourlyRateMajor * 100),
    Math.round(d.demoPriceMajor * 100),
    d.maxGroupSize,
    d.teachingFormat,
    d.timezone,
    auth.user.id
  );
  return NextResponse.json({ ok: true });
}
