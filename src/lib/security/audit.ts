import { getDb, newId } from "@/lib/db/client";
import { hashIdentifier } from "@/lib/auth/session";

export interface AuditInput {
  actorId?: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

export function logAudit(input: AuditInput): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO audit_logs (
        id, actor_id, actor_role, action, entity_type, entity_id, metadata_json, ip_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      newId("aud"),
      input.actorId || null,
      input.actorRole,
      input.action,
      input.entityType,
      input.entityId,
      JSON.stringify(input.metadata || {}),
      input.ip ? hashIdentifier(input.ip) : null
    );
  } catch (err) {
    console.error("[audit] failed to record log:", err);
  }
}
