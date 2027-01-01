import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  const storageProvider = (process.env.STORAGE_PROVIDER || "local").toLowerCase();
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        connected: false,
        storageProvider,
        message: "Supabase environment variables are not configured.",
      },
      { status: 503 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { count, error } = await supabase
      .from("instruments")
      .select("id", { count: "exact", head: true });

    if (error) {
      return NextResponse.json(
        {
          configured: true,
          connected: false,
          storageProvider,
          error: "Supabase query failed",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      configured: true,
      connected: true,
      storageProvider,
      instrumentCatalogCount: count ?? 0,
    });
  } catch {
    return NextResponse.json(
      {
        configured: true,
        connected: false,
        storageProvider,
        error: "Supabase connection failed",
      },
      { status: 503 }
    );
  }
}
