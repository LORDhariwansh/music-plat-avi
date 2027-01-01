import { NextResponse } from "next/server";
import { verifyWebhookSignature, type PaymentProviderName } from "@/lib/providers/payments";
import { settleConfirmedPayment } from "@/lib/services/payments";

export async function POST(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  if (!["sandbox", "stripe", "razorpay"].includes(provider)) {
    return NextResponse.json({ error: "Unsupported provider" }, { status: 400 });
  }
  const prov = provider as PaymentProviderName;

  if (prov === "sandbox" && process.env.NODE_ENV === "production" && process.env.ALLOW_SANDBOX_PAYMENTS !== "true") {
    return NextResponse.json({ error: "Sandbox webhooks disabled in production" }, { status: 403 });
  }

  const rawBody = await req.text();
  const sigHeader =
    req.headers.get("x-tunebridge-signature") ||
    req.headers.get("stripe-signature") ||
    req.headers.get("x-razorpay-signature");

  const verified = verifyWebhookSignature(prov, rawBody, sigHeader);
  if (!verified) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const paymentId = String(payload.paymentId || "");
  const eventId = String(payload.eventId || "");
  const eventType = String(payload.eventType || "payment.succeeded");
  const succeeded = Boolean(payload.succeeded !== false && eventType !== "payment.failed");

  if (!paymentId || !eventId) {
    return NextResponse.json({ error: "paymentId and eventId required" }, { status: 400 });
  }

  try {
    const result = settleConfirmedPayment({
      paymentId,
      provider: prov,
      eventId,
      eventType,
      signatureVerified: true,
      payload,
      succeeded,
      failureReason: payload.failureReason ? String(payload.failureReason) : undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Settlement error" },
      { status: 400 }
    );
  }
}
