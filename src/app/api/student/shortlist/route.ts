import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

const ToggleSchema = z.object({ teacherId: z.string().min(1) });

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["student", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = ToggleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "teacherId required" }, { status: 400 });

  const db = getDb();
  const exists = db
    .prepare("SELECT 1 FROM student_shortlists WHERE student_id = ? AND teacher_id = ?")
    .get(auth.user.id, parsed.data.teacherId);

  if (exists) {
    db.prepare("DELETE FROM student_shortlists WHERE student_id = ? AND teacher_id = ?").run(
      auth.user.id,
      parsed.data.teacherId
    );
    return NextResponse.json({ shortlisted: false });
  }
  db.prepare("INSERT INTO student_shortlists (student_id, teacher_id) VALUES (?, ?)").run(
    auth.user.id,
    parsed.data.teacherId
  );
  return NextResponse.json({ shortlisted: true });
}
