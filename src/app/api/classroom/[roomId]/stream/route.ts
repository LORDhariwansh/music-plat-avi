import { requireApiUser } from "@/lib/auth/session";
import { subscribeRoomEvents } from "@/lib/realtime/bus";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const { roomId } = await context.params;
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
