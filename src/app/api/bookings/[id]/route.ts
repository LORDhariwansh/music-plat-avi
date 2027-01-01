import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/security/audit";
import { dispatchNotification } from "@/lib/providers/notifications";

const ActionSchema = z.object({
  action: z.enum(["cancel", "reschedule"]),
  newStartUtc: z.string().optional(),
  reason: z.string().max(300).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const booking = db
    .prepare("SELECT * FROM class_bookings WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;

  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  const isOwner =
    String(booking.student_id) === auth.user.id ||
    String(booking.teacher_id) === auth.user.id ||
    auth.user.role === "admin";
  if (!isOwner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  if (parsed.data.action === "cancel") {
    db.prepare(
      "UPDATE class_bookings SET status = 'cancelled', cancellation_reason = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(parsed.data.reason || "Cancelled by participant", id);
    logAudit({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "booking.cancelled",
      entityType: "class_booking",
      entityId: id,
      metadata: { reason: parsed.data.reason },
    });
  } else if (parsed.data.action === "reschedule" && parsed.data.newStartUtc) {
    const newStartMs = new Date(parsed.data.newStartUtc).getTime();
    if (Number.isNaN(newStartMs)) {
      return NextResponse.json({ error: "Invalid reschedule timestamp" }, { status: 400 });
    }
    const newEndMs = newStartMs + Number(booking.duration_mins || 60) * 60_000;
    const otherSlots = db
      .prepare(
        `SELECT id, scheduled_start_utc, duration_mins
         FROM class_bookings
         WHERE teacher_id = ? AND id != ? AND status IN ('pending_payment','confirmed','in_progress')`
      )
      .all(String(booking.teacher_id), id) as { id: string; scheduled_start_utc: string; duration_mins: number }[];
    const conflict = otherSlots.some((s) => {
      const sStart = new Date(s.scheduled_start_utc).getTime();
      const sEnd = sStart + Number(s.duration_mins || 60) * 60_000;
      return newStartMs < sEnd && newEndMs > sStart;
    });
    if (conflict) {
      return NextResponse.json(
        { error: "Cannot reschedule: overlapping lesson already exists for this teacher." },
        { status: 409 }
      );
    }

    db.prepare(
      "UPDATE class_bookings SET scheduled_start_utc = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(parsed.data.newStartUtc, id);
    dispatchNotification({
      userId:
        auth.user.id === String(booking.student_id)
          ? String(booking.teacher_id)
          : String(booking.student_id),
      category: "reschedule",
      title: "Lesson rescheduled",
      body: `"${String(booking.title)}" moved to ${parsed.data.newStartUtc}.`,
      linkUrl: auth.user.id === String(booking.student_id) ? "/teacher/dashboard?tab=classes" : "/student/dashboard?tab=bookings",
    }).catch(() => {});
  }

  return NextResponse.json({
    booking: db.prepare("SELECT * FROM class_bookings WHERE id = ?").get(id),
  });
}
