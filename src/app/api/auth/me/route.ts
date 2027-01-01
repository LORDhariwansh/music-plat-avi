import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getSessionUser, isDevDemoAccountsEnabled } from "@/lib/auth/session";
import { evaluateDemoEligibility } from "@/lib/services/demoPolicy";

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({
      user: null,
      devDemoEnabled: isDevDemoAccountsEnabled(),
    });
  }

  const db = getDb();
  let demoEligibility = null;
  if (user.role === "student") {
    demoEligibility = evaluateDemoEligibility(db, {
      studentId: user.id,
      email: user.email,
      phoneE164: user.phone_e164,
    });
  }

  const unreadCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0")
      .get(user.id) as { c: number }
  ).c;

  return NextResponse.json({
    user,
    demoEligibility,
    unreadNotifications: unreadCount,
    devDemoEnabled: isDevDemoAccountsEnabled(),
  });
}
