import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { subscribeRoomEvents } from "@/lib/realtime/bus";
import { resolveRoomContext } from "@/lib/services/room";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const { roomId } = await context.params;
  const ctx = resolveRoomContext(roomId);
  if (!ctx) {
    return NextResponse.json({ error: "Classroom room not found" }, { status: 404 });
  }

  const db = getDb();
  const isHost = auth.user.id === ctx.teacherId || auth.user.role === "admin";
  const partRow = db
    .prepare("SELECT admission_status FROM class_participants WHERE room_id = ? AND user_id = ?")
    .get(roomId, auth.user.id) as { admission_status: string } | undefined;

  const canJoin =
    isHost ||
    auth.user.id === ctx.studentId ||
    Boolean(partRow && partRow.admission_status !== "removed") ||
    (ctx.mode === "group" && auth.user.role === "student");

  if (!canJoin) {
    return NextResponse.json(
      { error: "Not authorized to subscribe to this classroom" },
      { status: 403 }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: string) => {
        try {
          controller.enqueue(encoder.encode(data));
        } catch {
          // Closed
        }
      };

      send(`data: ${JSON.stringify({ type: "connected", roomId, userId: auth.user.id })}\n\n`);

      const unsub = subscribeRoomEvents(roomId, (event) => {
        // Respect targeted signaling messages (SDP offers/answers/ICE candidates)
        if (event.toUserId && event.toUserId !== auth.user.id) return;
        send(`data: ${JSON.stringify(event)}\n\n`);
      });

      const keepAlive = setInterval(() => {
        send(`: keepalive ${Date.now()}\n\n`);
      }, 20_000);

      req.signal.addEventListener("abort", () => {
        clearInterval(keepAlive);
        unsub();
        try {
          controller.close();
        } catch {
          // ignore
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
