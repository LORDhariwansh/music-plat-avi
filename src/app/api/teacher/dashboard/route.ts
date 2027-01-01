import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { safeJsonParse } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const tid = auth.user.id;

  const profileRow = db
    .prepare("SELECT * FROM teacher_profiles WHERE user_id = ?")
    .get(tid) as Record<string, unknown> | undefined;

  const availability = db
    .prepare("SELECT * FROM teacher_availability WHERE teacher_id = ? ORDER BY day_of_week, start_time_local")
    .all(tid);

  const bookings = db
    .prepare(`
      SELECT b.*, u.full_name as student_name, u.email as student_email,
             gc.room_id as shared_group_room_id
      FROM class_bookings b
      JOIN users u ON u.id = b.student_id
      LEFT JOIN group_classes gc ON gc.id = b.group_class_id
      WHERE b.teacher_id = ?
      ORDER BY b.scheduled_start_utc DESC
    `)
    .all(tid) as Record<string, unknown>[];

  const groupClasses = db
    .prepare(`
      SELECT gc.*,
             (SELECT COUNT(*) FROM class_participants cp WHERE cp.room_id = gc.room_id AND cp.role_in_room = 'student') as enrolled_count
      FROM group_classes gc
      WHERE gc.teacher_id = ?
      ORDER BY gc.scheduled_start_utc DESC
    `)
    .all(tid);

  const commissions = db
    .prepare(`
      SELECT pc.*, p.status as payment_status, p.purpose, p.confirmed_at
      FROM platform_commissions pc
      JOIN payments p ON p.id = pc.payment_id
      WHERE pc.teacher_id = ?
      ORDER BY pc.created_at DESC
    `)
    .all(tid) as Record<string, unknown>[];

  const payouts = db
    .prepare("SELECT * FROM teacher_payouts WHERE teacher_id = ? ORDER BY created_at DESC")
    .all(tid) as Record<string, unknown>[];

  const totalGrossCents = commissions.reduce((a, b) => a + Number(b.gross_cents || 0), 0);
  const totalCommissionCents = commissions.reduce((a, b) => a + Number(b.commission_cents || 0), 0);
  const totalNetCents = commissions.reduce((a, b) => a + Number(b.teacher_net_cents || 0), 0);
  const paidOutCents = payouts
    .filter((p) => p.status === "paid")
    .reduce((a, b) => a + Number(b.amount_cents || 0), 0);

  const summaries = db
    .prepare(`
      SELECT ls.*, u.full_name as student_name
      FROM lesson_summaries ls
      LEFT JOIN users u ON u.id = ls.student_id
      WHERE ls.teacher_id = ?
      ORDER BY ls.lesson_date DESC
    `)
    .all(tid) as Record<string, unknown>[];

  const submissions = db
    .prepare(`
      SELECT ps.*, h.title as homework_title, u.full_name as student_name
      FROM practice_submissions ps
      JOIN homework_assignments h ON h.id = ps.homework_id
      JOIN users u ON u.id = ps.student_id
      WHERE h.teacher_id = ?
      ORDER BY ps.submitted_at DESC
    `)
    .all(tid);

  const students = db
    .prepare(`
      SELECT DISTINCT u.id, u.full_name, u.email, u.timezone, u.country_code,
             sp.skill_level, sp.streak_days,
             (SELECT COUNT(*) FROM class_bookings cb WHERE cb.student_id = u.id AND cb.teacher_id = ?) as lessons_count
      FROM class_bookings b
      JOIN users u ON u.id = b.student_id
      LEFT JOIN student_profiles sp ON sp.user_id = u.id
      WHERE b.teacher_id = ?
    `)
    .all(tid, tid);

  const reviews = db
    .prepare(`
      SELECT r.*, u.full_name as student_name
      FROM reviews r JOIN users u ON u.id = r.student_id
      WHERE r.teacher_id = ? ORDER BY r.created_at DESC
    `)
    .all(tid);

  const materials = db
    .prepare("SELECT * FROM lesson_materials WHERE teacher_id = ? ORDER BY created_at DESC")
    .all(tid);

  const attendance = db
    .prepare(`
      SELECT ca.*, u.full_name as student_name
      FROM class_attendance ca
      JOIN users u ON u.id = ca.user_id
      WHERE ca.room_id IN (SELECT room_id FROM class_bookings WHERE teacher_id = ? UNION SELECT room_id FROM group_classes WHERE teacher_id = ?)
      ORDER BY ca.last_seen_at DESC
      LIMIT 40
    `)
    .all(tid, tid);

  const notifications = db
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
    .all(tid);

  return NextResponse.json({
    profile: profileRow
      ? {
          ...profileRow,
          instruments: safeJsonParse<string[]>(String(profileRow.instruments), []),
          genres: safeJsonParse<string[]>(String(profileRow.genres), []),
          languages: safeJsonParse<string[]>(String(profileRow.languages), []),
          skill_levels_taught: safeJsonParse<string[]>(String(profileRow.skill_levels_taught), []),
        }
      : null,
    availability,
    bookings: bookings.map((b) => ({
      ...b,
      join_room_id: b.shared_group_room_id ? String(b.shared_group_room_id) : String(b.room_id),
    })),
    groupClasses,
    earnings: {
      currency: String(profileRow?.currency || "USD"),
      totalGrossCents,
      totalCommissionCents,
      totalNetCents,
      paidOutCents,
      eligiblePayoutCents: Math.max(0, totalNetCents - paidOutCents),
      commissions,
      payouts,
    },
    summaries: summaries.map((s) => ({
      ...s,
      chords_covered: safeJsonParse<string[]>(String(s.chords_covered), []),
    })),
    submissions,
    students,
    reviews,
    materials,
    attendance,
    notifications,
  });
}
