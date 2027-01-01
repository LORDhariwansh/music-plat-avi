import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { getDemoPolicy } from "@/lib/services/demoPolicy";
import { safeJsonParse } from "@/lib/utils";

export async function GET(req: Request) {
  const auth = await requireApiUser(req, ["admin"]);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const policy = getDemoPolicy(db);

  const stats = {
    totalUsers: (db.prepare("SELECT COUNT(*) as c FROM users WHERE deleted_at IS NULL").get() as { c: number }).c,
    totalStudents: (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student' AND deleted_at IS NULL").get() as { c: number }).c,
    approvedTeachers: (db.prepare("SELECT COUNT(*) as c FROM teacher_profiles WHERE is_published = 1 AND is_verified = 1").get() as { c: number }).c,
    pendingApplications: (db.prepare("SELECT COUNT(*) as c FROM teacher_applications WHERE status IN ('submitted','documents_under_review','interview_scheduled','interview_completed')").get() as { c: number }).c,
    totalBookings: (db.prepare("SELECT COUNT(*) as c FROM class_bookings").get() as { c: number }).c,
    openDisputes: (db.prepare("SELECT COUNT(*) as c FROM reports_and_disputes WHERE status IN ('open','investigating')").get() as { c: number }).c,
  };

  // Convert revenue ledger to USD for unified reconciliation
  const currencies = db.prepare("SELECT * FROM currencies ORDER BY code").all() as {
    code: string;
    fx_rate_to_usd: number;
    default_tax_pct: number;
    tax_label: string;
    symbol: string;
    name: string;
  }[];
  const fx = new Map(currencies.map((c) => [c.code, c.fx_rate_to_usd]));

  const succeededPayments = db
    .prepare("SELECT total_cents, subtotal_cents, currency FROM payments WHERE status = 'succeeded'")
    .all() as { total_cents: number; subtotal_cents: number; currency: string }[];
  const gmvUsdCents = succeededPayments.reduce(
    (sum, p) => sum + Math.round(p.subtotal_cents / (fx.get(p.currency) || 1)),
    0
  );

  const commRows = db
    .prepare("SELECT commission_cents, teacher_net_cents, currency FROM platform_commissions")
    .all() as { commission_cents: number; teacher_net_cents: number; currency: string }[];
  const commissionUsdCents = commRows.reduce(
    (sum, c) => sum + Math.round(c.commission_cents / (fx.get(c.currency) || 1)),
    0
  );

  const applications = (
    db
      .prepare(`
        SELECT ta.*, ti.id as interview_id, ti.room_id as interview_room_id,
               ti.scheduled_start_utc as interview_start_utc, ti.status as interview_status,
               ti.score_instrument_proficiency, ti.score_teaching_ability,
               ti.score_communication, ti.score_musical_knowledge,
               ti.score_professionalism, ti.score_technical_readiness,
               ti.overall_notes as interview_notes, ti.recommendation,
               (SELECT tq.document_storage_key FROM teacher_qualifications tq WHERE tq.application_id = ta.id LIMIT 1) as doc_file_id,
               (SELECT tq.document_original_name FROM teacher_qualifications tq WHERE tq.application_id = ta.id LIMIT 1) as doc_name,
               (SELECT tq.verified_status FROM teacher_qualifications tq WHERE tq.application_id = ta.id LIMIT 1) as doc_status
        FROM teacher_applications ta
        LEFT JOIN teacher_interviews ti ON ti.application_id = ta.id
        ORDER BY ta.submitted_at DESC
      `)
      .all() as Record<string, unknown>[]
  ).map((a) => ({
    ...a,
    instruments: safeJsonParse<string[]>(String(a.instruments), []),
    genres: safeJsonParse<string[]>(String(a.genres), []),
    languages: safeJsonParse<string[]>(String(a.languages), []),
    portfolio_links: safeJsonParse<string[]>(String(a.portfolio_links), []),
  }));

  const teachers = db
    .prepare(`
      SELECT tp.*, u.full_name, u.email, u.is_suspended
      FROM teacher_profiles tp JOIN users u ON u.id = tp.user_id
      ORDER BY tp.updated_at DESC
    `)
    .all();

  const students = db
    .prepare(`
      SELECT u.id, u.full_name, u.email, u.country_code, u.timezone, u.is_suspended, u.created_at,
             tr.free_demos_used, tr.free_demos_allowed, tr.status as trial_status, tr.expires_at as trial_expires_at,
             (SELECT COUNT(*) FROM class_bookings cb WHERE cb.student_id = u.id) as bookings_count
      FROM users u
      LEFT JOIN trial_records tr ON tr.student_id = u.id
      WHERE u.role = 'student' AND u.deleted_at IS NULL
      ORDER BY u.created_at DESC
    `)
    .all();

  const liveClasses = db
    .prepare(`
      SELECT b.id, b.room_id, b.title, b.mode, b.status, b.scheduled_start_utc,
             t.full_name as teacher_name, s.full_name as student_name
      FROM class_bookings b
      JOIN users t ON t.id = b.teacher_id
      JOIN users s ON s.id = b.student_id
      WHERE b.status IN ('confirmed', 'in_progress')
      ORDER BY b.scheduled_start_utc ASC
      LIMIT 30
    `)
    .all();

  const payments = db
    .prepare(`
      SELECT p.*, s.full_name as student_name, t.full_name as teacher_name,
             pc.commission_cents, pc.teacher_net_cents
      FROM payments p
      JOIN users s ON s.id = p.student_id
      LEFT JOIN users t ON t.id = p.teacher_id
      LEFT JOIN platform_commissions pc ON pc.payment_id = p.id
      ORDER BY p.created_at DESC
      LIMIT 60
    `)
    .all();

  const payouts = db
    .prepare(`
      SELECT po.*, u.full_name as teacher_name
      FROM teacher_payouts po JOIN users u ON u.id = po.teacher_id
      ORDER BY po.created_at DESC
    `)
    .all();

  const reviews = db
    .prepare(`
      SELECT r.*, s.full_name as student_name, t.full_name as teacher_name
      FROM reviews r
      JOIN users s ON s.id = r.student_id
      JOIN users t ON t.id = r.teacher_id
      ORDER BY r.created_at DESC
    `)
    .all();

  const disputes = db
    .prepare(`
      SELECT d.*, r.full_name as reporter_name
      FROM reports_and_disputes d JOIN users r ON r.id = d.reporter_id
      ORDER BY d.created_at DESC
    `)
    .all();

  const coupons = db.prepare("SELECT * FROM coupons ORDER BY created_at DESC").all();
  const packages = db.prepare("SELECT * FROM packages ORDER BY created_at DESC").all();

  const auditLogs = db
    .prepare(`
      SELECT al.*, u.full_name as actor_name
      FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_id
      ORDER BY al.created_at DESC
      LIMIT 80
    `)
    .all();

  const duplicateBlocks = db
    .prepare(`
      SELECT de.*, u.full_name as student_name
      FROM demo_eligibility de JOIN users u ON u.id = de.student_id
      WHERE de.is_blocked_duplicate = 1
      ORDER BY de.claimed_at DESC LIMIT 20
    `)
    .all();

  return NextResponse.json({
    stats: {
      ...stats,
      gmvUsdCents,
      commissionUsdCents,
    },
    policy,
    currencies,
    applications,
    teachers,
    students,
    liveClasses,
    payments,
    payouts,
    reviews,
    disputes,
    coupons,
    packages,
    auditLogs,
    duplicateBlocks,
  });
}
