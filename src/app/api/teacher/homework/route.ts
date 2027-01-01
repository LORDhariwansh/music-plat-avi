import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { dispatchNotification } from "@/lib/providers/notifications";

const CreateHwSchema = z.object({
  studentId: z.string().min(1),
  title: z.string().min(3).max(160),
  instructions: z.string().min(5).max(2000),
  targetBpm: z.number().int().min(30).max(240).optional(),
  targetChords: z.array(z.string()).max(16).default([]),
  recommendedMins: z.number().int().min(5).max(180).default(15),
  dueDate: z.string().optional(),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateHwSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid homework payload" },
      { status: 400 }
    );
  }

  const db = getDb();
  const d = parsed.data;
  const studentExists = db
    .prepare("SELECT 1 FROM class_bookings WHERE teacher_id = ? AND student_id = ? LIMIT 1")
    .get(auth.user.id, d.studentId);

  if (!studentExists && auth.user.role !== "admin") {
    return NextResponse.json(
      { error: "You can only assign homework to your own students." },
      { status: 403 }
    );
  }

  const id = newId("hw");
  const due =
    d.dueDate ||
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  db.prepare(`
    INSERT INTO homework_assignments (
      id, teacher_id, student_id, title, instructions, target_bpm,
      target_chords, recommended_mins, due_date, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'assigned')
  `).run(
    id,
    auth.user.id,
    d.studentId,
    d.title.trim(),
    d.instructions.trim(),
    d.targetBpm || null,
    JSON.stringify(d.targetChords),
    d.recommendedMins,
    due
  );

  dispatchNotification({
    userId: d.studentId,
    category: "homework",
    title: "New practice assignment",
    body: `${auth.user.full_name} assigned "${d.title.trim()}".`,
    linkUrl: "/student/dashboard?tab=homework",
  }).catch(() => {});

  return NextResponse.json(
    { homework: db.prepare("SELECT * FROM homework_assignments WHERE id = ?").get(id) },
    { status: 201 }
  );
}
