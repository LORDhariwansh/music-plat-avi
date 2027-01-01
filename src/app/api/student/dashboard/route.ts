import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { evaluateDemoEligibility } from "@/lib/services/demoPolicy";
import { safeJsonParse } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = await requireApiUser(req, ["student", "admin"]);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const uid = auth.user.id;

  const profileRow = db
    .prepare("SELECT * FROM student_profiles WHERE user_id = ?")
    .get(uid) as Record<string, unknown> | undefined;

  const demoEligibility = evaluateDemoEligibility(db, {
    studentId: uid,
    email: auth.user.email,
    phoneE164: auth.user.phone_e164,
  });

  const bookings = db
    .prepare(`
      SELECT b.*, u.full_name as teacher_name, tp.country_code as teacher_country,
             gc.room_id as shared_group_room_id,
             (SELECT r.rating FROM reviews r WHERE r.booking_id = b.id) as review_rating
      FROM class_bookings b
      JOIN users u ON u.id = b.teacher_id
      JOIN teacher_profiles tp ON tp.user_id = b.teacher_id
      LEFT JOIN group_classes gc ON gc.id = b.group_class_id
      WHERE b.student_id = ?
      ORDER BY b.scheduled_start_utc DESC
    `)
    .all(uid) as Record<string, unknown>[];

  const mappedBookings: Record<string, unknown>[] = bookings.map((b) => ({
    ...b,
    join_room_id: b.shared_group_room_id ? String(b.shared_group_room_id) : String(b.room_id),
  }));

  const shortlisted = db
    .prepare(`
      SELECT tp.user_id, tp.slug, u.full_name, tp.headline, tp.instruments, tp.hourly_rate_cents,
             tp.demo_price_cents, tp.currency, tp.avg_rating, tp.country_code
      FROM student_shortlists ss
      JOIN teacher_profiles tp ON tp.user_id = ss.teacher_id
      JOIN users u ON u.id = tp.user_id
      WHERE ss.student_id = ?
    `)
    .all(uid) as Record<string, unknown>[];

  const summaries = db
    .prepare(`
      SELECT ls.*, u.full_name as teacher_name
      FROM lesson_summaries ls
      JOIN users u ON u.id = ls.teacher_id
      WHERE ls.student_id = ? AND ls.status = 'approved_shared'
      ORDER BY ls.lesson_date DESC
    `)
    .all(uid) as Record<string, unknown>[];

  const homework = db
    .prepare(`
      SELECT h.*, u.full_name as teacher_name,
             (SELECT ps.id FROM practice_submissions ps WHERE ps.homework_id = h.id ORDER BY ps.submitted_at DESC LIMIT 1) as last_submission_id,
             (SELECT ps.teacher_feedback FROM practice_submissions ps WHERE ps.homework_id = h.id ORDER BY ps.submitted_at DESC LIMIT 1) as last_feedback,
             (SELECT ps.score FROM practice_submissions ps WHERE ps.homework_id = h.id ORDER BY ps.submitted_at DESC LIMIT 1) as last_score,
             (SELECT ps.media_original_name FROM practice_submissions ps WHERE ps.homework_id = h.id ORDER BY ps.submitted_at DESC LIMIT 1) as last_media_name
      FROM homework_assignments h
      JOIN users u ON u.id = h.teacher_id
      WHERE h.student_id = ?
      ORDER BY h.created_at DESC
    `)
    .all(uid);

  const progress = db
    .prepare("SELECT * FROM progress_records WHERE student_id = ? ORDER BY recorded_on ASC")
    .all(uid) as Record<string, unknown>[];

  const allChordsLearned = new Set<string>();
  const allTechniques = new Set<string>();
  let totalPracticeMins = 0;
  const milestones: { date: string; label: string }[] = [];
  for (const p of progress) {
    totalPracticeMins += Number(p.practice_mins || 0);
    for (const c of safeJsonParse<string[]>(String(p.chords_learned), [])) allChordsLearned.add(c);
    for (const t of safeJsonParse<string[]>(String(p.techniques_learned), [])) allTechniques.add(t);
    if (p.milestone_label) milestones.push({ date: String(p.recorded_on), label: String(p.milestone_label) });
  }

  const payments = db
    .prepare(`
      SELECT p.*, u.full_name as teacher_name
      FROM payments p
      LEFT JOIN users u ON u.id = p.teacher_id
      WHERE p.student_id = ?
      ORDER BY p.created_at DESC
    `)
    .all(uid);

  const subscriptions = db
    .prepare(`
      SELECT s.*, pk.title as package_title, pk.kind as package_kind
      FROM subscriptions s JOIN packages pk ON pk.id = s.package_id
      WHERE s.student_id = ?
      ORDER BY s.created_at DESC
    `)
    .all(uid);

  const notifications = db
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30")
    .all(uid);

  const materials = db
    .prepare(`
      SELECT DISTINCT lm.*, u.full_name as teacher_name
      FROM lesson_materials lm
      JOIN users u ON u.id = lm.teacher_id
      LEFT JOIN class_bookings cb ON cb.teacher_id = lm.teacher_id AND cb.student_id = ?
      WHERE lm.is_downloadable = 1 AND (cb.id IS NOT NULL OR lm.room_id IS NULL)
      ORDER BY lm.created_at DESC
    `)
    .all(uid);

  const completedCount = mappedBookings.filter((b) => b.status === "completed").length;

  return NextResponse.json({
    profile: profileRow
      ? {
          ...profileRow,
          preferred_instruments: safeJsonParse<string[]>(String(profileRow.preferred_instruments), []),
          preferred_genres: safeJsonParse<string[]>(String(profileRow.preferred_genres), []),
          preferred_languages: safeJsonParse<string[]>(String(profileRow.preferred_languages), []),
        }
      : null,
    demoEligibility,
    bookings: mappedBookings,
    shortlisted: shortlisted.map((s) => ({
      ...s,
      instruments: safeJsonParse<string[]>(String(s.instruments), []),
    })),
    summaries: summaries.map((s) => ({
      ...s,
      topics_covered: safeJsonParse<string[]>(String(s.topics_covered), []),
      chords_covered: safeJsonParse<string[]>(String(s.chords_covered), []),
      homework_plan: safeJsonParse(String(s.homework_plan), []),
      flashcards: safeJsonParse(String(s.flashcards_json), []),
      quiz: safeJsonParse(String(s.quiz_json), []),
    })),
    homework: homework.map((h) => {
      const hr = h as Record<string, unknown>;
      return {
        ...hr,
        target_chords: safeJsonParse<string[]>(String(hr.target_chords), []),
      };
    }),
    progressSeries: progress.map((p) => ({
      date: String(p.recorded_on),
      minutes: Number(p.practice_mins),
      chordsCount: safeJsonParse<string[]>(String(p.chords_learned), []).length,
    })),
    stats: {
      classesAttended: completedCount,
      practiceHours: Number((totalPracticeMins / 60).toFixed(1)),
      totalPracticeMins,
      chordsLearned: Array.from(allChordsLearned),
      techniquesLearned: Array.from(allTechniques),
      milestones,
      streakDays: Number(profileRow?.streak_days || 0),
      weeklyGoalMins: Number(profileRow?.weekly_practice_goal_mins || 180),
      assignmentsCompleted: (homework as Record<string, unknown>[]).filter((h) => h.status !== "assigned").length,
    },
    payments,
    subscriptions,
    notifications,
    materials,
  });
}
