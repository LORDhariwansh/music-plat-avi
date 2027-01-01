import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  destroySessionByToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE_NAME}=`));
  const token = match ? decodeURIComponent(match.split("=").slice(1).join("=")) : undefined;
  destroySessionByToken(token);
  return clearSessionCookie(NextResponse.json({ ok: true }));
}
