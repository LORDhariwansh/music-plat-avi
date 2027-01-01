import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

export async function PATCH(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => ({})) as { id?: string; markAll?: boolean };
  const db = getDb();
  if (body.markAll) {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(auth.user.id);
  } else if (body.id) {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?").run(
      body.id,
      auth.user.id
    );
  }
  return NextResponse.json({ ok: true });
}
