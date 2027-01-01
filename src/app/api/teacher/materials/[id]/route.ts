import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const mat = db
    .prepare("SELECT id, teacher_id FROM lesson_materials WHERE id = ?")
    .get(id) as { id: string; teacher_id: string } | undefined;

  if (!mat) return NextResponse.json({ error: "Material not found" }, { status: 404 });
  if (mat.teacher_id !== auth.user.id && auth.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  db.prepare("DELETE FROM lesson_materials WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
