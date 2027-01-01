import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/security/audit";

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const uid = auth.user.id;
  const payload = {
    exportedAt: new Date().toISOString(),
    user: auth.user,
    studentProfile: db.prepare("SELECT * FROM student_profiles WHERE user_id = ?").get(uid),
    bookings: db.prepare("SELECT * FROM class_bookings WHERE student_id = ? OR teacher_id = ?").all(uid, uid),
    payments: db.prepare("SELECT * FROM payments WHERE student_id = ? OR teacher_id = ?").all(uid, uid),
    lessonSummaries: db.prepare("SELECT * FROM lesson_summaries WHERE student_id = ? OR teacher_id = ?").all(uid, uid),
    homework: db.prepare("SELECT * FROM homework_assignments WHERE student_id = ? OR teacher_id = ?").all(uid, uid),
    progressRecords: db.prepare("SELECT * FROM progress_records WHERE student_id = ?").all(uid),
    notifications: db.prepare("SELECT * FROM notifications WHERE user_id = ?").all(uid),
  };

  logAudit({
    actorId: uid,
    actorRole: auth.user.role,
    action: "account.data_exported",
    entityType: "user",
    entityId: uid,
  });

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="tunebridge-export-${uid}.json"`,
    },
  });
}
