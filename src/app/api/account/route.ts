import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { clearSessionCookie, requireApiUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/security/audit";

export async function DELETE(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const db = getDb();
  const uid = auth.user.id;
  // Soft-anonymize for financial ledger integrity while removing personal identifiers & sessions
  const anonymized = `deleted+${uid}@anonymized.invalid`;
  db.prepare(`
    UPDATE users
    SET deleted_at = datetime('now'),
        email = ?,
        normalized_email = ?,
        full_name = 'Deleted User',
        phone_e164 = NULL,
        password_hash = NULL,
        is_suspended = 1
    WHERE id = ?
  `).run(anonymized, anonymized, uid);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(uid);

  logAudit({
    actorId: uid,
    actorRole: auth.user.role,
    action: "account.deleted",
    entityType: "user",
    entityId: uid,
  });

  return clearSessionCookie(NextResponse.json({ ok: true, message: "Account anonymized and sessions revoked." }), req);
}
