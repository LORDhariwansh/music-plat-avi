import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/session";
import { safeJsonParse } from "@/lib/utils";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const instrument = (url.searchParams.get("instrument") || "").trim().toLowerCase();
  const genre = (url.searchParams.get("genre") || "").trim().toLowerCase();
  const country = (url.searchParams.get("country") || "").trim().toUpperCase();
  const language = (url.searchParams.get("language") || "").trim().toLowerCase();
  const level = (url.searchParams.get("level") || "").trim().toLowerCase();
  const format = (url.searchParams.get("format") || "").trim().toLowerCase();
  const minExp = Number(url.searchParams.get("minExperience") || 0);
  const minRating = Number(url.searchParams.get("minRating") || 0);
  const maxPriceUsd = Number(url.searchParams.get("maxPriceUsd") || 0);
  const dayOfWeek = url.searchParams.get("day");
  const sort = url.searchParams.get("sort") || "rating";

  const db = getDb();
  const sessionUser = await getSessionUser(req);

  const currencies = db
    .prepare("SELECT code, fx_rate_to_usd FROM currencies")
    .all() as { code: string; fx_rate_to_usd: number }[];
  const fxMap = new Map(currencies.map((c) => [c.code, c.fx_rate_to_usd]));

  // Strict marketplace rule: ONLY verified & published approved teachers appear!
  const rows = db
    .prepare(`
      SELECT tp.*, u.full_name, u.avatar_url
      FROM teacher_profiles tp
      JOIN users u ON u.id = tp.user_id
      WHERE tp.is_published = 1 AND tp.is_verified = 1 AND u.is_suspended = 0 AND u.deleted_at IS NULL
    `)
    .all() as Record<string, unknown>[];

  const availRows = db
    .prepare("SELECT teacher_id, day_of_week FROM teacher_availability WHERE is_active = 1")
    .all() as { teacher_id: string; day_of_week: number }[];
  const availMap = new Map<string, Set<number>>();
  for (const a of availRows) {
    if (!availMap.has(a.teacher_id)) availMap.set(a.teacher_id, new Set());
    availMap.get(a.teacher_id)!.add(a.day_of_week);
  }

  let shortlistedIds = new Set<string>();
  if (sessionUser) {
    const sl = db
      .prepare("SELECT teacher_id FROM student_shortlists WHERE student_id = ?")
      .all(sessionUser.id) as { teacher_id: string }[];
    shortlistedIds = new Set(sl.map((r) => r.teacher_id));
  }

  let teachers = rows.map((r) => {
    const rateToUsd = fxMap.get(String(r.currency)) || 1;
    const hourlyUsdCents = Math.round(Number(r.hourly_rate_cents) / rateToUsd);
    const demoUsdCents = Math.round(Number(r.demo_price_cents) / rateToUsd);
    return {
      user_id: String(r.user_id),
      slug: String(r.slug),
      full_name: String(r.full_name),
      avatar_url: r.avatar_url ? String(r.avatar_url) : null,
      headline: String(r.headline),
      bio: String(r.bio),
      country_code: String(r.country_code),
      timezone: String(r.timezone),
      intro_video_url: r.intro_video_url ? String(r.intro_video_url) : null,
      instruments: safeJsonParse<string[]>(String(r.instruments), []),
      genres: safeJsonParse<string[]>(String(r.genres), []),
      languages: safeJsonParse<string[]>(String(r.languages), []),
      skill_levels_taught: safeJsonParse<string[]>(String(r.skill_levels_taught), []),
      experience_years: Number(r.experience_years),
      teaching_format: String(r.teaching_format),
      currency: String(r.currency),
      hourly_rate_cents: Number(r.hourly_rate_cents),
      demo_price_cents: Number(r.demo_price_cents),
      hourly_usd_cents: hourlyUsdCents,
      demo_usd_cents: demoUsdCents,
      max_group_size: Number(r.max_group_size),
      is_verified: Boolean(r.is_verified),
      avg_rating: Number(r.avg_rating),
      review_count: Number(r.review_count),
      total_students: Number(r.total_students),
      total_lessons_taught: Number(r.total_lessons_taught),
      response_time_label: String(r.response_time_label),
      available_days: Array.from(availMap.get(String(r.user_id)) || []),
      is_shortlisted: shortlistedIds.has(String(r.user_id)),
    };
  });

  if (q) {
    teachers = teachers.filter((t) =>
      [t.full_name, t.headline, t.bio, ...t.instruments, ...t.genres]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }
  if (instrument) {
    teachers = teachers.filter((t) =>
      t.instruments.some((i) => i.toLowerCase() === instrument)
    );
  }
  if (genre) {
    teachers = teachers.filter((t) =>
      t.genres.some((g) => g.toLowerCase().includes(genre))
    );
  }
  if (country) {
    teachers = teachers.filter((t) => t.country_code === country);
  }
  if (language) {
    teachers = teachers.filter((t) =>
      t.languages.some((l) => l.toLowerCase() === language)
    );
  }
  if (level) {
    teachers = teachers.filter((t) =>
      t.skill_levels_taught.some((s) => s.toLowerCase() === level)
    );
  }
  if (format === "private" || format === "group") {
    teachers = teachers.filter(
      (t) => t.teaching_format === format || t.teaching_format === "both"
    );
  }
  if (minExp > 0) {
    teachers = teachers.filter((t) => t.experience_years >= minExp);
  }
  if (minRating > 0) {
    teachers = teachers.filter((t) => t.avg_rating >= minRating);
  }
  if (maxPriceUsd > 0) {
    teachers = teachers.filter((t) => t.hourly_usd_cents <= maxPriceUsd * 100);
  }
  if (dayOfWeek !== null && dayOfWeek !== "" && !Number.isNaN(Number(dayOfWeek))) {
    const dow = Number(dayOfWeek);
    teachers = teachers.filter((t) => t.available_days.includes(dow));
  }

  if (sort === "price_asc") teachers.sort((a, b) => a.hourly_usd_cents - b.hourly_usd_cents);
  else if (sort === "price_desc") teachers.sort((a, b) => b.hourly_usd_cents - a.hourly_usd_cents);
  else if (sort === "experience") teachers.sort((a, b) => b.experience_years - a.experience_years);
  else if (sort === "students") teachers.sort((a, b) => b.total_students - a.total_students);
  else teachers.sort((a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count);

  const page = Math.max(1, Number(url.searchParams.get("page") || 1) || 1);
  const limit = Math.min(48, Math.max(1, Number(url.searchParams.get("limit") || 12) || 12));
  const total = teachers.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const pagedTeachers = teachers.slice((page - 1) * limit, page * limit);

  // Also include upcoming public group classes
  const groupClasses = db
    .prepare(`
      SELECT gc.*, u.full_name as teacher_name,
             (SELECT COUNT(*) FROM class_participants cp WHERE cp.room_id = gc.room_id AND cp.role_in_room = 'student') as enrolled_count
      FROM group_classes gc
      JOIN users u ON u.id = gc.teacher_id
      WHERE gc.status = 'scheduled'
      ORDER BY gc.scheduled_start_utc ASC
      LIMIT 12
    `)
    .all();

  return NextResponse.json({
    teachers: pagedTeachers,
    groupClasses,
    total,
    page,
    limit,
    totalPages,
  });
}
