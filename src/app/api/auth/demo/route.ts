import { NextResponse } from "next/server";

/**
 * Passwordless demo bypass authentication has been removed.
 * All users (including staging QA users) must authenticate via /api/auth/login
 * with real scrypt-verified credentials.
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Passwordless demo sign-in has been disabled. Please sign in with your email and password.",
    },
    { status: 403 }
  );
}
