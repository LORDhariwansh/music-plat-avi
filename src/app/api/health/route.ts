import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  try {
    const db = getDb();
    const row = db.prepare("SELECT COUNT(*) as c FROM instruments").get() as { c: number };
    return NextResponse.json({
      ok: true,
      status: "healthy",
      timestamp: new Date().toISOString(),
      database: {
        sqliteReady: row.c >= 0,
        instrumentCount: row.c,
        supabaseConfigured: isSupabaseConfigured(),
      },
      storageProvider: (process.env.STORAGE_PROVIDER || "local").toLowerCase(),
      videoProvider:
        process.env.VIDEO_PROVIDER === "livekit" && process.env.LIVEKIT_API_KEY
          ? "livekit"
          : process.env.VIDEO_PROVIDER === "agora" && process.env.AGORA_APP_ID
          ? "agora"
          : "webrtc_mesh",
    });
  } catch {
    return NextResponse.json(
      { ok: false, status: "degraded" },
      { status: 503 }
    );
  }
}
