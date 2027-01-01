import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/session";
import { safeJsonParse } from "@/lib/utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const user = await getSessionUser(req);

  const row = db
    .prepare(`
      SELECT tp.*, u.full_name, u.avatar_url
      FROM teacher_profiles tp
      JOIN users u ON u.id = tp.user_id
      WHERE (tp.user_id = ? OR tp.slug = ?) AND u.deleted_at IS NULL
    `)
    .get(id, id) as Record<string, unknown> | undefined;

  if (!row) {
    return NextResponse.json({ error: "Teacher not found" }, { status: 404 });
  }

  const isOwnerOrAdmin =
    user && (user.id === String(row.user_id) || user.role === "admin");
  if ((!row.is_published || !row.is_verified) && !isOwnerOrAdmin) {
    return NextResponse.json({ error: "Teacher profile is not published" }, { status: 404 });
  }

  const teacherId = String(row.user_id);
  const qualifications = db
    .prepare(
      `SELECT id, title, institution, year_awarded, verified_status
       FROM teacher_qualifications WHERE teacher_user_id = ? ORDER BY year_awarded DESC`
    )
    .all(teacherId);

  const availability = db
    .prepare(
      `SELECT * FROM teacher_availability WHERE teacher_id = ? AND is_active = 1 ORDER BY day_of_week, start_time_local`
    )
    .all(teacherId);

  const reviews = db
    .prepare(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name as student_name
       FROM reviews r JOIN users u ON u.id = r.student_id
       WHERE r.teacher_id = ? AND r.is_visible = 1
       ORDER BY r.created_at DESC`
    )
    .all(teacherId);

  const groupClasses = db
    .prepare(
      `SELECT gc.*,
              (SELECT COUNT(*) FROM class_participants cp WHERE cp.room_id = gc.room_id AND cp.role_in_room = 'student') as enrolled_count
       FROM group_classes gc
       WHERE gc.teacher_id = ? AND gc.status = 'scheduled'
       ORDER BY gc.scheduled_start_utc ASC`
    )
    .all(teacherId);

  const packages = db
    .prepare(
      `SELECT * FROM packages WHERE (teacher_id = ? OR teacher_id IS NULL) AND is_active = 1 ORDER BY price_cents ASC`
    )
    .all(teacherId);

  const courses = db
    .prepare(
      `SELECT * FROM courses WHERE teacher_id = ? AND is_published = 1`
    )
    .all(teacherId);

  let isShortlisted = false;
  if (user) {
    isShortlisted = Boolean(
      db
        .prepare("SELECT 1 FROM student_shortlists WHERE student_id = ? AND teacher_id = ?")
        .get(user.id, teacherId)
    );
  }

  // Generate concrete upcoming bookable UTC slots over the next 7 days from availability windows
  const upcomingSlots: { startUtc: string; durationMins: number }[] = [];
  const now = new Date();
  for (let d = 0; d < 7; d++) {
    const dt = new Date(now);
    dt.setUTCDate(now.getUTCDate() + d);
    const dow = dt.getUTCDay();
    const match = (availability as { day_of_week: number; start_time_local: string; slot_duration_mins: number }[]).find(
      (a) => a.day_of_week === dow
    );
    if (!match) continue;
    for (const hr of [11, 14, 17, 19]) {
      const slot = new Date(dt);
      slot.setUTCHours(hr, 0, 0, 0);
      if (slot.getTime() > now.getTime() + 30 * 60_000) {
        upcomingSlots.push({
          startUtc: slot.toISOString(),
          durationMins: match.slot_duration_mins || 60,
        });
      }
    }
  }

  return NextResponse.json({
    teacher: {
      user_id: teacherId,
      slug: String(row.slug),
      full_name: String(row.full_name),
      headline: String(row.headline),
      bio: String(row.bio),
      country_code: String(row.country_code),
      timezone: String(row.timezone),
      intro_video_url: row.intro_video_url ? String(row.intro_video_url) : null,
      instruments: safeJsonParse<string[]>(String(row.instruments), []),
      genres: safeJsonParse<string[]>(String(row.genres), []),
      languages: safeJsonParse<string[]>(String(row.languages), []),
      skill_levels_taught: safeJsonParse<string[]>(String(row.skill_levels_taught), []),
      experience_years: Number(row.experience_years),
      teaching_format: String(row.teaching_format),
      currency: String(row.currency),
      hourly_rate_cents: Number(row.hourly_rate_cents),
      demo_price_cents: Number(row.demo_price_cents),
      max_group_size: Number(row.max_group_size),
      is_verified: Boolean(row.is_verified),
      avg_rating: Number(row.avg_rating),
      review_count: Number(row.review_count),
      total_students: Number(row.total_students),
      total_lessons_taught: Number(row.total_lessons_taught),
      response_time_label: String(row.response_time_label),
      is_shortlisted: isShortlisted,
    },
    qualifications,
    availability,
    upcomingSlots: upcomingSlots.slice(0, 16),
    reviews,
    groupClasses,
    packages,
    courses,
  });
}
