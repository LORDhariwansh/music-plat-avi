import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/security/audit";

export async function PATCH(req: Request) {
  const auth = await requireApiUser(req, ["admin"]);
  if ("response" in auth) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = getDb();

  if (body.kind === "demo_policy") {
    db.prepare(`
      UPDATE demo_policies
      SET trial_window_days = COALESCE(?, trial_window_days),
          free_demo_limit = COALESCE(?, free_demo_limit),
          platform_commission_pct = COALESCE(?, platform_commission_pct),
          enforce_identity_fingerprint = COALESCE(?, enforce_identity_fingerprint),
          max_global_group_size = COALESCE(?, max_global_group_size),
          updated_by = ?,
          updated_at = datetime('now')
      WHERE id = 'global'
    `).run(
      body.trial_window_days !== undefined ? Number(body.trial_window_days) : null,
      body.free_demo_limit !== undefined ? Number(body.free_demo_limit) : null,
      body.platform_commission_pct !== undefined ? Number(body.platform_commission_pct) : null,
      body.enforce_identity_fingerprint !== undefined ? (body.enforce_identity_fingerprint ? 1 : 0) : null,
      body.max_global_group_size !== undefined ? Number(body.max_global_group_size) : null,
      auth.user.id
    );
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "policy.updated",
      entityType: "demo_policy",
      entityId: "global",
      metadata: body,
    });
    return NextResponse.json({ policy: db.prepare("SELECT * FROM demo_policies WHERE id = 'global'").get() });
  }

  if (body.kind === "currency") {
    db.prepare(`
      UPDATE currencies SET fx_rate_to_usd = ?, default_tax_pct = ?, tax_label = ?, updated_at = datetime('now') WHERE code = ?
    `).run(
      Number(body.fx_rate_to_usd),
      Number(body.default_tax_pct),
      String(body.tax_label || "Tax"),
      String(body.code).toUpperCase()
    );
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "currency.updated",
      entityType: "currency",
      entityId: String(body.code),
      metadata: body,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.kind === "coupon") {
    const code = String(body.code || "").trim().toUpperCase();
    if (!code) return NextResponse.json({ error: "Coupon code required" }, { status: 400 });
    db.prepare(`
      INSERT INTO coupons (code, description, discount_pct, discount_flat_cents, currency, max_redemptions, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(code) DO UPDATE SET description = excluded.description, is_active = excluded.is_active
    `).run(
      code,
      String(body.description || "Promotional discount"),
      body.discount_pct ? Number(body.discount_pct) : null,
      body.discount_flat_cents ? Number(body.discount_flat_cents) : null,
      String(body.currency || "USD").toUpperCase(),
      Number(body.max_redemptions || 100)
    );
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "coupon.upserted",
      entityType: "coupon",
      entityId: code,
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported policy update" }, { status: 400 });
}
