import crypto from "node:crypto";

export type PaymentProviderName = "stripe" | "razorpay" | "sandbox";

export interface CheckoutIntentInput {
  paymentId: string;
  idempotencyKey: string;
  amountCents: number;
  currency: string;
  description: string;
  customerEmail: string;
  countryCode: string;
  preferredProvider?: PaymentProviderName;
}

export interface CheckoutIntentResult {
  provider: PaymentProviderName;
  providerPaymentId: string;
  clientAction: "sandbox_confirm" | "redirect" | "razorpay_modal";
  redirectUrl?: string;
  isLiveProcessor: boolean;
  notice?: string;
}

export function selectPaymentProvider(
  countryCode: string,
  requested?: PaymentProviderName
): PaymentProviderName {
  if (requested === "stripe" && process.env.STRIPE_SECRET_KEY) return "stripe";
  if (requested === "razorpay" && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return "razorpay";
  }
  const envDefault = (process.env.PAYMENT_PROVIDER || "sandbox").toLowerCase();
  if (countryCode.toUpperCase() === "IN" && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return "razorpay";
  }
  if (envDefault === "stripe" && process.env.STRIPE_SECRET_KEY) return "stripe";
  if (envDefault === "razorpay" && process.env.RAZORPAY_KEY_ID) return "razorpay";
  return "sandbox";
}

export function isSandboxPaymentAllowed(): boolean {
  if (process.env.ALLOW_SANDBOX_PAYMENTS === "true") return true;
  return process.env.NODE_ENV !== "production";
}

export async function createCheckoutIntent(
  input: CheckoutIntentInput
): Promise<CheckoutIntentResult> {
  const provider = selectPaymentProvider(input.countryCode, input.preferredProvider);

  if (provider === "stripe" && process.env.STRIPE_SECRET_KEY) {
    return {
      provider: "stripe",
      providerPaymentId: `cs_adapter_${input.paymentId}`,
      clientAction: "redirect",
      redirectUrl: `/api/payments/stripe/checkout?paymentId=${encodeURIComponent(input.paymentId)}`,
      isLiveProcessor: true,
      notice: "Stripe Connect adapter selected. Wire Stripe Checkout API call with STRIPE_SECRET_KEY.",
    };
  }

  if (provider === "razorpay" && process.env.RAZORPAY_KEY_ID) {
    return {
      provider: "razorpay",
      providerPaymentId: `order_adapter_${input.paymentId}`,
      clientAction: "razorpay_modal",
      isLiveProcessor: true,
      notice: "Razorpay regional adapter selected. Configure order creation + webhook secret.",
    };
  }

  if (!isSandboxPaymentAllowed()) {
    throw new Error(
      "No live payment processor is configured. Sandbox payments are disabled in production."
    );
  }

  return {
    provider: "sandbox",
    providerPaymentId: `sbx_pi_${crypto.randomBytes(6).toString("hex")}`,
    clientAction: "sandbox_confirm",
    isLiveProcessor: false,
    notice:
      "Development Sandbox Payment Mode — server executes real idempotency, signed webhook verification, commission split, and booking release without charging a card.",
  };
}

export function signSandboxWebhook(rawBody: string): string {
  const secret = process.env.SESSION_SECRET || "tunebridge-dev-session-secret";
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifyWebhookSignature(
  provider: PaymentProviderName,
  rawBody: string,
  signatureHeader: string | null
): boolean {
  if (!signatureHeader) return false;
  let secret = "";
  if (provider === "stripe") secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  else if (provider === "razorpay") secret = process.env.RAZORPAY_WEBHOOK_SECRET || "";
  else secret = process.env.SESSION_SECRET || "tunebridge-dev-session-secret";
  if (!secret) return false;

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const sigClean = signatureHeader.replace(/^sha256=/, "").trim();
  if (expected.length !== sigClean.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sigClean));
}
