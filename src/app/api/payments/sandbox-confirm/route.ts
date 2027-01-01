import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { isSandboxPaymentAllowed, signSandboxWebhook } from "@/lib/providers/payments";
import { settleConfirmedPayment } from "@/lib/services/payments";

const ConfirmSchema = z.object({
  paymentId: z.string().min(1),
  outcome: z.enum(["succeed", "fail"]).default("succeed"),
});

/**
 * Explicit development-only sandbox checkout confirmation endpoint.
 * Still verifies ownership, HMAC-signs the webhook payload, and settles idempotently.
 */
export async function POST(req: Request) {
  if (!isSandboxPaymentAllowed()) {
    return NextResponse.json(
      { error: "Sandbox payment confirmation is disabled in production." },
      { status: 403 }
    );
  }
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = ConfirmSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });

  const db = getDb();
  const payment = db
    .prepare("SELECT * FROM payments WHERE id = ?")
    .get(parsed.data.paymentId) as Record<string, unknown> | undefined;
  if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  if (String(payment.student_id) !== auth.user.id && auth.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (String(payment.provider) !== "sandbox") {
    return NextResponse.json({ error: "Only sandbox payments can be confirmed here" }, { status: 400 });
  }

  const evtPayload = {
    eventId: `evt_${parsed.data.paymentId}_${parsed.data.outcome}`,
    eventType: parsed.data.outcome === "succeed" ? "payment.succeeded" : "payment.failed",
    paymentId: parsed.data.paymentId,
    succeeded: parsed.data.outcome === "succeed",
  };
  const sig = signSandboxWebhook(JSON.stringify(evtPayload));

  const settled = settleConfirmedPayment({
    paymentId: parsed.data.paymentId,
    provider: "sandbox",
    eventId: evtPayload.eventId,
    eventType: evtPayload.eventType,
    signatureVerified: Boolean(sig),
    payload: evtPayload,
    succeeded: evtPayload.succeeded,
    failureReason: evtPayload.succeeded ? undefined : "Simulated declined payment in sandbox",
  });

  const booking = settled.bookingId
    ? db.prepare("SELECT * FROM class_bookings WHERE id = ?").get(settled.bookingId)
    : null;

  return NextResponse.json({ settled, booking });
}
