import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Controlled cleanup script removing confirmed dummy seed users and their
 * dependent fake marketplace records while STRICTLY PRESERVING the admin
 * account (`admin@tunebridge.io`) and any genuine non-dummy accounts.
 *
 * Usage:
 *   npx tsx scripts/cleanup-dummy-data.ts --dry-run
 *   npx tsx scripts/cleanup-dummy-data.ts
 */

const CONFIRMED_DUMMY_EMAILS = new Set([
  "maya@example.com",
  "kenji@example.com",
  "sophie@example.com",
  "arjun@example.com",
  "elena.rossi@tunebridge.io",
  "marcus.cole@tunebridge.io",
  "haruto.sato@tunebridge.io",
  "camila.silva@tunebridge.io",
  "david.okonkwo@tunebridge.io",
  "ananya.rao@tunebridge.io",
  "lukas.berger@example.com",
  "sofia.mendes@example.com",
]);

const PRESERVED_ADMIN_EMAILS = new Set(["admin@tunebridge.io"]);

const DUMMY_ROOM_IDS = [
  "room_lesson_past_01",
  "room_lesson_past_02",
  "room_studio_live_01",
  "room_group_campfire_01",
  "room_group_campfire_01_s1",
  "room_group_piano_02",
  "room_group_bossa_03",
  "room_studio_piano_01",
  "room_interview_lukas_01",
];

function getDbPath(): string {
  const configured = process.env.SQLITE_DB_PATH || "./data/tunebridge.db";
  return path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
}

function main() {
  const dryRun = process.argv.includes("--dry-run");
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    console.log(`[info] No local SQLite DB found at ${dbPath}. Nothing to clean.`);
    return;
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");

  const allUsers = db
    .prepare("SELECT id, email, role, full_name FROM users ORDER BY created_at ASC")
    .all() as { id: string; email: string; role: string; full_name: string }[];

  const toDelete = allUsers.filter(
    (u) => CONFIRMED_DUMMY_EMAILS.has(u.email.toLowerCase()) && !PRESERVED_ADMIN_EMAILS.has(u.email.toLowerCase())
  );
  const toPreserve = allUsers.filter((u) => !toDelete.some((d) => d.id === u.id));

  console.log("=== CLEANUP PLAN ===");
  console.log(`Mode: ${dryRun ? "DRY RUN (no changes written)" : "EXECUTE"}`);
  console.log(`Preserved accounts (${toPreserve.length}):`);
  for (const u of toPreserve) console.log(`  [KEEP] ${u.role} | ${u.email} | ${u.full_name}`);
  console.log(`Confirmed dummy accounts to remove (${toDelete.length}):`);
  for (const u of toDelete) console.log(`  [DEL]  ${u.role} | ${u.email} | ${u.full_name}`);

  if (dryRun) {
    console.log("\nDry run complete. Re-run without --dry-run to execute cleanup with automatic backup.");
    return;
  }

  // Automatic rollback backup before modifying DB
  const backupDir = path.join(path.dirname(dbPath), "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `tunebridge.pre-cleanup.${stamp}.db`);
  db.exec("PRAGMA wal_checkpoint(FULL);");
  fs.copyFileSync(dbPath, backupPath);
  console.log(`[backup] Created rollback snapshot at ${backupPath}`);

  if (toDelete.length === 0) {
    console.log("[info] No confirmed dummy users left to delete.");
    return;
  }

  const ids = toDelete.map((u) => u.id);
  const placeholders = ids.map(() => "?").join(",");
  const roomPlaceholders = DUMMY_ROOM_IDS.map(() => "?").join(",");

  db.exec("BEGIN IMMEDIATE");
  try {
    // Delete dependent dummy records in FK-safe order
    db.prepare(`DELETE FROM reviews WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM practice_submissions WHERE student_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM homework_assignments WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM lesson_summaries WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM detected_musical_notes WHERE room_id IN (${roomPlaceholders})`).run(...DUMMY_ROOM_IDS);
    db.prepare(`DELETE FROM chord_events WHERE room_id IN (${roomPlaceholders}) OR teacher_id IN (${placeholders})`).run(...DUMMY_ROOM_IDS, ...ids);
    db.prepare(`DELETE FROM classroom_messages WHERE room_id IN (${roomPlaceholders}) OR sender_id IN (${placeholders})`).run(...DUMMY_ROOM_IDS, ...ids);
    db.prepare(`DELETE FROM lesson_bookmarks WHERE room_id IN (${roomPlaceholders}) OR created_by IN (${placeholders})`).run(...DUMMY_ROOM_IDS, ...ids);
    db.prepare(`DELETE FROM whiteboard_strokes WHERE room_id IN (${roomPlaceholders}) OR user_id IN (${placeholders})`).run(...DUMMY_ROOM_IDS, ...ids);
    db.prepare(`DELETE FROM lesson_materials WHERE teacher_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM courses WHERE teacher_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM class_attendance WHERE user_id IN (${placeholders}) OR room_id IN (${roomPlaceholders})`).run(...ids, ...DUMMY_ROOM_IDS);
    db.prepare(`DELETE FROM class_participants WHERE user_id IN (${placeholders}) OR room_id IN (${roomPlaceholders})`).run(...ids, ...DUMMY_ROOM_IDS);
    db.prepare(`DELETE FROM recording_consents WHERE user_id IN (${placeholders}) OR room_id IN (${roomPlaceholders})`).run(...ids, ...DUMMY_ROOM_IDS);
    db.prepare(`DELETE FROM refunds WHERE payment_id IN (SELECT id FROM payments WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders}))`).run(...ids, ...ids);
    db.prepare(`DELETE FROM platform_commissions WHERE teacher_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM payment_events WHERE payment_id IN (SELECT id FROM payments WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders}))`).run(...ids, ...ids);
    db.prepare(`DELETE FROM payments WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM teacher_payouts WHERE teacher_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM subscriptions WHERE student_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM packages WHERE teacher_id IN (${placeholders}) OR id = 'pkg_03'`).run(...ids);
    db.prepare(`DELETE FROM demo_eligibility WHERE student_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM trial_records WHERE student_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM class_bookings WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM group_classes WHERE teacher_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM teacher_interviews WHERE application_id IN (SELECT id FROM teacher_applications WHERE user_id IN (${placeholders}))`).run(...ids);
    db.prepare(`DELETE FROM teacher_qualifications WHERE teacher_user_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM teacher_verification_records WHERE teacher_user_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM teacher_applications WHERE user_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM teacher_availability WHERE teacher_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM student_shortlists WHERE student_id IN (${placeholders}) OR teacher_id IN (${placeholders})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM progress_records WHERE student_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM notifications WHERE user_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM reports_and_disputes WHERE reporter_id IN (${placeholders}) OR target_user_id IN (${placeholders})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM stored_files WHERE owner_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM student_profiles WHERE user_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM teacher_profiles WHERE user_id IN (${placeholders})`).run(...ids);
    // Clean only dummy seed audit entries and users
    db.prepare(`DELETE FROM audit_logs WHERE id IN ('aud_01','aud_02')`).run();
    db.prepare(`DELETE FROM coupons WHERE code IN ('WELCOME15','GROUP10') AND redemptions_used IN (12,4)`).run();
    db.prepare(`DELETE FROM users WHERE id IN (${placeholders})`).run(...ids);
    db.exec("COMMIT");
    console.log(`[ok] Removed ${toDelete.length} dummy accounts and dependent fake records.`);
  } catch (err) {
    db.exec("ROLLBACK");
    console.error("[error] Rolled back cleanup:", err);
    process.exit(1);
  }

  const remaining = db.prepare("SELECT role, COUNT(*) as c FROM users GROUP BY role").all();
  console.log("[remaining users by role]", remaining);
  console.log("[remaining bookings]", db.prepare("SELECT COUNT(*) as c FROM class_bookings").get());
  console.log("[remaining payments]", db.prepare("SELECT COUNT(*) as c FROM payments").get());
}

main();
