import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { dispatchNotification } from "@/lib/providers/notifications";

const SubmitHwSchema = z.object({
  homeworkId: z.string().min(1),
  notes: z.string().max(1000).default(""),
  durationMins: z.number().int().min(1).max(300).default(15),
  mediaFileId: z.string().optional(),
  mediaOriginalName: z.string().optional(),
  mediaMimeType: z.string().optional(),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["student", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = SubmitHwSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid submission" }, { status: 400 });

  const db = getDb();
  const hw = db
    .prepare("SELECT * FROM homework_assignments WHERE id = ?")
    .get(parsed.data.homeworkId) as Record<string, unknown> | undefined;
  if (!hw) return NextResponse.json({ error: "Homework not found" }, { status: 404 });
  if (String(hw.student_id) !== auth.user.id && auth.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const subId = newId("subm");
  db.prepare(`
    INSERT INTO practice_submissions (
      id, homework_id, student_id, notes, duration_mins, media_storage_key, media_original_name, media_mime_type
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    subId,
    parsed.data.homeworkId,
    auth.user.id,
    parsed.data.notes,
    parsed.data.durationMins,
    parsed.data.mediaFileId || null,
    parsed.data.mediaOriginalName || null,
    parsed.data.mediaMimeType || null
  );

  db.prepare("UPDATE homework_assignments SET status = 'submitted' WHERE id = ?").run(
    parsed.data.homeworkId
  );

  // Record practice progress automatically
  db.prepare(`
    INSERT INTO progress_records (id, student_id, recorded_on, practice_mins, chords_learned, techniques_learned, source)
    VALUES (?, ?, ?, ?, ?, '["Practice recording submitted"]', 'homework')
  `).run(
    newId("prg"),
    auth.user.id,
    new Date().toISOString().slice(0, 10),
    parsed.data.durationMins,
    String(hw.target_chords || "[]")
  );
  db.prepare(`
    UPDATE student_profiles
    SET total_practice_mins = total_practice_mins + ?, streak_days = streak_days + 1, updated_at = datetime('now')
    WHERE user_id = ?
  `).run(parsed.data.durationMins, auth.user.id);

  dispatchNotification({
    userId: String(hw.teacher_id),
    category: "homework",
    title: "Practice recording submitted",
    body: `${auth.user.full_name} submitted work for "${String(hw.title)}".`,
    linkUrl: "/teacher/dashboard?tab=students",
  }).catch(() => {});

  return NextResponse.json({ id: subId, ok: true }, { status: 201 });
}
