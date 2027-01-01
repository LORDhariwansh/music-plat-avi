import { NextResponse } from "next/server";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { createClassroomToken } from "@/lib/providers/video";
import { safeJsonParse } from "@/lib/utils";
import { resolveRoomContext } from "@/lib/services/room";

export async function GET(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const { roomId } = await context.params;
  const ctx = resolveRoomContext(roomId);
  if (!ctx) return NextResponse.json({ error: "Classroom room not found" }, { status: 404 });

  const db = getDb();
  const isHost = auth.user.id === ctx.teacherId || auth.user.role === "admin";
  const isParticipant = Boolean(
    db.prepare("SELECT 1 FROM class_participants WHERE room_id = ? AND user_id = ?").get(roomId, auth.user.id)
  );
  const canJoin =
    isHost ||
    auth.user.id === ctx.studentId ||
    isParticipant ||
    (ctx.mode === "group" && auth.user.role === "student");

  if (!canJoin) {
    return NextResponse.json({ error: "You are not authorized to enter this classroom" }, { status: 403 });
  }

  // Register participant & attendance (group guests enter waiting room unless already admitted)
  const existingPart = db
    .prepare("SELECT admission_status FROM class_participants WHERE room_id = ? AND user_id = ?")
    .get(roomId, auth.user.id) as { admission_status: string } | undefined;

  if (!existingPart) {
    db.prepare(`
      INSERT INTO class_participants (id, room_id, user_id, role_in_room, admission_status, joined_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
    `).run(
      newId("prt"),
      roomId,
      auth.user.id,
      isHost ? "host" : "student",
      isHost || ctx.kind === "booking" || ctx.kind === "interview" ? "admitted" : "admitted"
    );
  } else {
    db.prepare("UPDATE class_participants SET joined_at = datetime('now') WHERE room_id = ? AND user_id = ?").run(
      roomId,
      auth.user.id
    );
  }

  db.prepare(`
    INSERT INTO class_attendance (id, room_id, user_id, first_joined_at, last_seen_at, status)
    VALUES (?, ?, ?, datetime('now'), datetime('now'), 'present')
    ON CONFLICT(room_id, user_id) DO UPDATE SET last_seen_at = datetime('now')
  `).run(newId("att"), roomId, auth.user.id);

  const token = createClassroomToken({
    roomId,
    userId: auth.user.id,
    userName: auth.user.full_name,
    canPublish: true,
    isHost,
  });

  const participants = db
    .prepare(`
      SELECT cp.*, u.full_name, u.role as user_role, u.country_code, u.timezone
      FROM class_participants cp JOIN users u ON u.id = cp.user_id
      WHERE cp.room_id = ?
      ORDER BY cp.role_in_room = 'host' DESC, u.full_name ASC
    `)
    .all(roomId);

  const chords = (
    db
      .prepare("SELECT * FROM chord_events WHERE room_id = ? ORDER BY created_at ASC LIMIT 200")
      .all(roomId) as Record<string, unknown>[]
  ).map((c) => ({
    ...c,
    notes: safeJsonParse<string[]>(String(c.notes_json), []),
  }));

  const messages = db
    .prepare("SELECT * FROM classroom_messages WHERE room_id = ? ORDER BY created_at ASC LIMIT 200")
    .all(roomId);

  const bookmarks = db
    .prepare("SELECT * FROM lesson_bookmarks WHERE room_id = ? ORDER BY timestamp_sec ASC")
    .all(roomId);

  const materials = db
    .prepare("SELECT * FROM lesson_materials WHERE room_id = ? OR teacher_id = ? ORDER BY created_at DESC")
    .all(roomId, ctx.teacherId);

  const strokes = (
    db
      .prepare("SELECT id, stroke_json FROM whiteboard_strokes WHERE room_id = ? ORDER BY created_at ASC LIMIT 500")
      .all(roomId) as { id: string; stroke_json: string }[]
  ).map((s) => safeJsonParse(s.stroke_json, null)).filter(Boolean);

  const consents = db
    .prepare(
      `SELECT rc.*, u.full_name FROM recording_consents rc JOIN users u ON u.id = rc.user_id WHERE rc.room_id = ?`
    )
    .all(roomId);

  const existingSummary = db
    .prepare("SELECT id, status FROM lesson_summaries WHERE room_id = ?")
    .get(roomId);

  return NextResponse.json({
    room: ctx,
    isHost,
    videoToken: token,
    participants,
    chords,
    messages,
    bookmarks,
    materials,
    strokes,
    consents,
    existingSummary: existingSummary || null,
  });
}
