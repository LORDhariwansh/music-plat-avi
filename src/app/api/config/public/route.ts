import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { BRAND_CONFIG } from "@/lib/config/brand";
import { getDemoPolicy } from "@/lib/services/demoPolicy";
import { isDevDemoAccountsEnabled } from "@/lib/auth/session";

export async function GET() {
  const db = getDb();
  const policy = getDemoPolicy(db);
  const currencies = db
    .prepare("SELECT code, symbol, name, fx_rate_to_usd, tax_label, default_tax_pct FROM currencies WHERE is_active = 1 ORDER BY code")
    .all();
  const instruments = db.prepare("SELECT * FROM instruments ORDER BY name").all();
  const genres = db.prepare("SELECT * FROM music_genres ORDER BY name").all();
  const languages = db.prepare("SELECT * FROM languages ORDER BY name").all();

  return NextResponse.json({
    brand: BRAND_CONFIG,
    demoPolicy: policy,
    currencies,
    instruments,
    genres,
    languages,
    integrations: {
      videoProvider:
        process.env.VIDEO_PROVIDER === "livekit" && process.env.LIVEKIT_API_KEY
          ? "livekit"
          : process.env.VIDEO_PROVIDER === "agora" && process.env.AGORA_APP_ID
          ? "agora"
          : "webrtc_mesh",
      paymentProvider: process.env.STRIPE_SECRET_KEY
        ? "stripe"
        : process.env.RAZORPAY_KEY_ID
        ? "razorpay"
        : "sandbox",
      aiProvider: process.env.OPENAI_API_KEY ? "openai" : "evidence_engine",
      googleOAuthConfigured: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      emailProvider: process.env.RESEND_API_KEY ? "resend" : "console",
      devDemoAccountsEnabled: isDevDemoAccountsEnabled(),
    },
  });
}
