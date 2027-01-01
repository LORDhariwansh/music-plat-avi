import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { createHomeworkFromApprovedSummary } from "@/lib/providers/ai";
import { dispatchNotification } from "@/lib/providers/notifications";
import { safeJsonParse } from "@/lib/utils";

function formatSummary(row: Record<string, unknown>) {
  return {
    ...row,
    topics_covered: safeJsonParse<string[]>(String(row.topics_covered), []),
    theory_concepts: safeJsonParse<string[]>(String(row.theory_concepts), []),
    chords_covered: safeJsonParse<string[]>(String(row.chords_covered), []),
    notes_practised: safeJsonParse<string[]>(String(row.notes_practised), []),
    techniques: safeJsonParse<string[]>(String(row.techniques), []),
    exercises_completed: safeJsonParse<string[]>(String(row.exercises_completed), []),
    areas_to_improve: safeJsonParse<string[]>(String(row.areas_to_improve), []),
    homework_plan: safeJsonParse<{ title: string; minutes: number; detail: string }[]>(String(row.homework_plan), []),
    flashcards: safeJsonParse<{ front: string; back: string }[]>(String(row.flashcards_json), []),
    quiz: safeJsonParse<{ question: string; options: string[]; answerIndex: number }[]>(String(row.quiz_json), []),
    chapters: safeJsonParse<{ time: string; label: string }[]>(String(row.chapters_json), []),
  };
}

export async function GET(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const { roomId } = await context.params;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT ls.*, u.full_name as teacher_name, s.full_name as student_name
       FROM lesson_summaries ls
       JOIN users u ON u.id = ls.teacher_id
       LEFT JOIN users s ON s.id = ls.student_id
       WHERE ls.room_id = ?`
    )
    .get(roomId) as Record<string, unknown> | undefined;

  if (!row) return NextResponse.json({ error: "Report not generated yet" }, { status: 404 });

  const isTeacherOrAdmin = auth.user.id === String(row.teacher_id) || auth.user.role === "admin";
  const isStudentOwner = auth.user.id === String(row.student_id);

  if (!isTeacherOrAdmin && !(isStudentOwner && row.status === "approved_shared")) {
    return NextResponse.json(
      { error: "This report is pending teacher review and cannot be viewed yet." },
      { status: 403 }
    );
  }

  return NextResponse.json({ report: formatSummary(row), canEdit: isTeacherOrAdmin });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const { roomId } = await context.params;
  const db = getDb();
  const row = db.prepare("SELECT * FROM lesson_summaries WHERE room_id = ?").get(roomId) as Record<string, unknown> | undefined;
  if (!row) return NextResponse.json({ error: "Report not found" }, { status: 404 });
  if (String(row.teacher_id) !== auth.user.id && auth.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const approve = Boolean(body.approveAndShare);

  db.prepare(`
    UPDATE lesson_summaries
    SET teacher_comments = COALESCE(?, teacher_comments),
        suggested_next_lesson = COALESCE(?, suggested_next_lesson),
        topics_covered = COALESCE(?, topics_covered),
        areas_to_improve = COALESCE(?, areas_to_improve),
        recommended_practice_mins = COALESCE(?, recommended_practice_mins),
        status = ?,
        approved_at = CASE WHEN ? = 1 THEN datetime('now') ELSE approved_at END,
        updated_at = datetime('now')
    WHERE room_id = ?
  `).run(
    body.teacher_comments !== undefined ? String(body.teacher_comments) : null,
    body.suggested_next_lesson !== undefined ? String(body.suggested_next_lesson) : null,
    Array.isArray(body.topics_covered) ? JSON.stringify(body.topics_covered) : null,
    Array.isArray(body.areas_to_improve) ? JSON.stringify(body.areas_to_improve) : null,
    body.recommended_practice_mins !== undefined ? Number(body.recommended_practice_mins) : null,
    approve ? "approved_shared" : String(row.status),
    approve ? 1 : 0,
    roomId
  );

  if (approve) {
    createHomeworkFromApprovedSummary(String(row.id));
    if (row.student_id) {
      dispatchNotification({
        userId: String(row.student_id),
        category: "summary",
        title: "New lesson summary & practice plan",
        body: `${auth.user.full_name} approved and shared your report.`,
        linkUrl: `/classroom/${roomId}/report`,
      }).catch(() => {});
    }
  }

  const updated = db
    .prepare(
      `SELECT ls.*, u.full_name as teacher_name, s.full_name as student_name
       FROM lesson_summaries ls JOIN users u ON u.id = ls.teacher_id LEFT JOIN users s ON s.id = ls.student_id
       WHERE ls.room_id = ?`
    )
    .get(roomId) as Record<string, unknown>;

  return NextResponse.json({ report: formatSummary(updated) });
}
