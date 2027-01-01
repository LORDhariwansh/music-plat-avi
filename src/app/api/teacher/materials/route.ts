import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { publishRoomEvent } from "@/lib/realtime/bus";

const MatSchema = z.object({
  title: z.string().min(2).max(160),
  materialType: z.enum(["pdf", "sheet_music", "audio", "exercise", "link"]),
  roomId: z.string().optional(),
  storageKey: z.string().optional(),
  originalFilename: z.string().optional(),
  externalUrl: z.string().optional(),
  isDownloadable: z.boolean().default(true),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = MatSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid material data" }, { status: 400 });

  const db = getDb();
  const id = newId("mat");
  const d = parsed.data;
  db.prepare(`
    INSERT INTO lesson_materials (
      id, teacher_id, room_id, title, material_type, storage_key, original_filename, external_url, is_downloadable
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    auth.user.id,
    d.roomId || null,
    d.title,
    d.materialType,
    d.storageKey || null,
    d.originalFilename || null,
    d.externalUrl || null,
    d.isDownloadable ? 1 : 0
  );

  const row = db.prepare("SELECT * FROM lesson_materials WHERE id = ?").get(id);
  if (d.roomId) {
    publishRoomEvent({ type: "material", roomId: d.roomId, payload: row });
  }
  return NextResponse.json({ material: row }, { status: 201 });
}
