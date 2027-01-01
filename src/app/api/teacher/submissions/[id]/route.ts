import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { dispatchNotification } from "@/lib/providers/notifications";

const FeedbackSchema = z.object({
  feedback: z.string().min(2).max(1200),
  score: z.number().int().min(1).max(5),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = FeedbackSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });

  const db = getDb();
  const sub = db
    .prepare(
      `SELECT ps.*, h.teacher_id, h.title as hw_title
       FROM practice_submissions ps JOIN homework_assignments h ON h.id = ps.homework_id
       WHERE ps.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!sub) return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  if (String(sub.teacher_id) !== auth.user.id && auth.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  db.prepare(`
    UPDATE practice_submissions SET teacher_feedback = ?, score = ?, reviewed_at = datetime('now') WHERE id = ?
  `).run(parsed.data.feedback, parsed.data.score, id);
  db.prepare("UPDATE homework_assignments SET status = 'reviewed' WHERE id = ?").run(
    String(sub.homework_id)
  );

  dispatchNotification({
    userId: String(sub.student_id),
    category: "homework",
    title: "Teacher feedback on your practice",
    body: `${auth.user.full_name} scored "${String(sub.hw_title)}" (${parsed.data.score}/5).`,
    linkUrl: "/student?tab=homework",
  }).catch(() => {});

  return NextResponse.json({ ok: true });
}
