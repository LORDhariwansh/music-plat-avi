import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { publishRoomEvent } from "@/lib/realtime/bus";
import { resolveRoomContext } from "@/lib/services/room";
import { dispatchNotification } from "@/lib/providers/notifications";

const SendMessageSchema = z.object({
  roomId: z.string().min(1),
  body: z.string().min(1).max(1200),
});

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const uid = auth.user.id;

  // Build authorized threads strictly from rooms where this user is a participant / teacher / student
  let threads: Record<string, unknown>[] = [];
  if (auth.user.role === "admin") {
    threads = db
      .prepare(`
        SELECT b.room_id, b.title, b.mode, b.status,
               t.full_name as teacher_name, s.full_name as student_name,
               (SELECT COUNT(*) FROM classroom_messages m WHERE m.room_id = b.room_id) as message_count,
               (SELECT m.body FROM classroom_messages m WHERE m.room_id = b.room_id ORDER BY m.created_at DESC LIMIT 1) as last_message,
               (SELECT m.created_at FROM classroom_messages m WHERE m.room_id = b.room_id ORDER BY m.created_at DESC LIMIT 1) as last_message_at
        FROM class_bookings b
        JOIN users t ON t.id = b.teacher_id
        JOIN users s ON s.id = b.student_id
        ORDER BY COALESCE(last_message_at, b.updated_at) DESC
        LIMIT 30
      `)
      .all() as Record<string, unknown>[];
  } else {
    threads = db
      .prepare(`
        SELECT DISTINCT b.room_id, b.title, b.mode, b.status,
               b.teacher_id, b.student_id,
               t.full_name as teacher_name, s.full_name as student_name,
               (SELECT COUNT(*) FROM classroom_messages m WHERE m.room_id = b.room_id) as message_count,
               (SELECT m.body FROM classroom_messages m WHERE m.room_id = b.room_id ORDER BY m.created_at DESC LIMIT 1) as last_message,
               (SELECT m.created_at FROM classroom_messages m WHERE m.room_id = b.room_id ORDER BY m.created_at DESC LIMIT 1) as last_message_at
        FROM class_bookings b
        JOIN users t ON t.id = b.teacher_id
        JOIN users s ON s.id = b.student_id
        WHERE b.student_id = ? OR b.teacher_id = ?
        ORDER BY COALESCE(last_message_at, b.updated_at) DESC
        LIMIT 30
      `)
      .all(uid, uid) as Record<string, unknown>[];
  }

  const url = new URL(req.url);
  const selectedRoomId = url.searchParams.get("roomId") || (threads[0]?.room_id ? String(threads[0].room_id) : null);

  let messages: Record<string, unknown>[] = [];
  if (selectedRoomId) {
    const ctx = resolveRoomContext(selectedRoomId);
    const allowed =
      auth.user.role === "admin" ||
      (ctx && (ctx.teacherId === uid || ctx.studentId === uid)) ||
      Boolean(db.prepare("SELECT 1 FROM class_participants WHERE room_id = ? AND user_id = ?").get(selectedRoomId, uid));
    if (allowed) {
      messages = db
        .prepare("SELECT * FROM classroom_messages WHERE room_id = ? ORDER BY created_at ASC LIMIT 200")
        .all(selectedRoomId) as Record<string, unknown>[];
    }
  }

  return NextResponse.json({
    threads,
    selectedRoomId,
    messages,
  });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const raw = await req.json().catch(() => null);
  const parsed = SendMessageSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid message" }, { status: 400 });
  }

  const { roomId, body } = parsed.data;
  const ctx = resolveRoomContext(roomId);
  if (!ctx) return NextResponse.json({ error: "Thread not found" }, { status: 404 });

  const db = getDb();
  const allowed =
    auth.user.role === "admin" ||
    ctx.teacherId === auth.user.id ||
    ctx.studentId === auth.user.id ||
    Boolean(db.prepare("SELECT 1 FROM class_participants WHERE room_id = ? AND user_id = ?").get(roomId, auth.user.id));

  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = newId("msg");
  const cleanBody = body.trim();
  db.prepare(`
    INSERT INTO classroom_messages (id, room_id, sender_id, sender_name, sender_role, body)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, roomId, auth.user.id, auth.user.full_name, auth.user.role, cleanBody);

  const msg = db.prepare("SELECT * FROM classroom_messages WHERE id = ?").get(id);
  publishRoomEvent({ type: "chat", roomId, fromUserId: auth.user.id, payload: msg });

  const recipientId =
    auth.user.id === ctx.teacherId ? ctx.studentId : ctx.teacherId;
  if (recipientId && recipientId !== auth.user.id) {
    dispatchNotification({
      userId: recipientId,
      category: "system",
      title: `New message from ${auth.user.full_name}`,
      body: cleanBody.slice(0, 120),
      linkUrl:
        recipientId === ctx.teacherId
          ? "/teacher/dashboard?tab=messages"
          : "/student/dashboard?tab=messages",
    }).catch(() => {});
  }

  return NextResponse.json({ message: msg }, { status: 201 });
}
