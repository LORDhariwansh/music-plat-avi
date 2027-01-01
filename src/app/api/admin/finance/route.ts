import { NextResponse } from "next/server";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/security/audit";
import { dispatchNotification } from "@/lib/providers/notifications";

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["admin"]);
  if ("response" in auth) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");
  const db = getDb();

  if (action === "refund") {
    const paymentId = String(body.paymentId || "");
    const payment = db.prepare("SELECT * FROM payments WHERE id = ?").get(paymentId) as Record<string, unknown> | undefined;
    if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    const amountCents = Number(body.amountCents || payment.total_cents);
    db.prepare(
      "INSERT INTO refunds (id, payment_id, booking_id, amount_cents, currency, reason, status, processed_by) VALUES (?, ?, ?, ?, ?, ?, 'processed', ?)"
    ).run(
      newId("ref"),
      paymentId,
      payment.booking_id ? String(payment.booking_id) : null,
      amountCents,
      String(payment.currency),
      String(body.reason || "Admin issued refund"),
      auth.user.id
    );
    db.prepare("UPDATE payments SET status = 'refunded' WHERE id = ?").run(paymentId);
    if (payment.booking_id) {
      db.prepare("UPDATE class_bookings SET status = 'refunded' WHERE id = ?").run(String(payment.booking_id));
    }
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "payment.refunded",
      entityType: "payment",
      entityId: paymentId,
      metadata: { amountCents, reason: body.reason },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "approve_payout") {
    const payoutId = String(body.payoutId || "");
    const payout = db.prepare("SELECT * FROM teacher_payouts WHERE id = ?").get(payoutId) as Record<string, unknown> | undefined;
    if (!payout) return NextResponse.json({ error: "Payout not found" }, { status: 404 });
    const ref = `tr_${Date.now().toString(36)}`;
    db.prepare(
      "UPDATE teacher_payouts SET status = 'paid', approved_by = ?, transfer_ref = ?, paid_at = datetime('now') WHERE id = ?"
    ).run(auth.user.id, ref, payoutId);
    dispatchNotification({
      userId: String(payout.teacher_id),
      category: "payout",
      title: "Payout processed",
      body: `Transfer ${ref} (${String(payout.currency)} ${(Number(payout.amount_cents) / 100).toFixed(2)}) has been released.`,
      linkUrl: "/teacher?tab=earnings",
    }).catch(() => {});
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "payout.paid",
      entityType: "teacher_payout",
      entityId: payoutId,
      metadata: { transferRef: ref },
    });
    return NextResponse.json({ ok: true, transferRef: ref });
  }

  if (action === "create_payout") {
    const teacherId = String(body.teacherId || "");
    const amountCents = Number(body.amountCents || 0);
    const currency = String(body.currency || "USD");
    const id = newId("po");
    db.prepare(`
      INSERT INTO teacher_payouts (id, teacher_id, period_start, period_end, amount_cents, currency, provider, status)
      VALUES (?, ?, date('now','-14 day'), date('now'), ?, ?, 'stripe_connect', 'pending')
    `).run(id, teacherId, amountCents, currency);
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "payout.created",
      entityType: "teacher_payout",
      entityId: id,
    });
    return NextResponse.json({ ok: true, id });
  }

  if (action === "moderate_review") {
    db.prepare("UPDATE reviews SET is_visible = ?, moderated_by = ? WHERE id = ?").run(
      body.isVisible ? 1 : 0,
      auth.user.id,
      String(body.reviewId)
    );
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "review.moderated",
      entityType: "review",
      entityId: String(body.reviewId),
      metadata: { isVisible: body.isVisible },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "toggle_suspend") {
    db.prepare("UPDATE users SET is_suspended = ? WHERE id = ?").run(
      body.suspend ? 1 : 0,
      String(body.userId)
    );
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: body.suspend ? "user.suspended" : "user.unsuspended",
      entityType: "user",
      entityId: String(body.userId),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "resolve_dispute") {
    db.prepare(
      "UPDATE reports_and_disputes SET status = ?, resolution_notes = ?, resolved_by = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(
      String(body.status || "resolved"),
      String(body.notes || "Resolved by operations"),
      auth.user.id,
      String(body.disputeId)
    );
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "dispute.resolved",
      entityType: "report",
      entityId: String(body.disputeId),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "broadcast_notification") {
    const title = String(body.title || "").trim();
    const msg = String(body.body || "").trim();
    const audience = String(body.audience || "all");
    if (!title || !msg) return NextResponse.json({ error: "Title and message required" }, { status: 400 });
    const users = (
      audience === "all"
        ? db.prepare("SELECT id FROM users WHERE deleted_at IS NULL").all()
        : db.prepare("SELECT id FROM users WHERE role = ? AND deleted_at IS NULL").all(audience)
    ) as { id: string }[];
    for (const u of users) {
      dispatchNotification({ userId: u.id, category: "system", title, body: msg, channels: ["in_app"] }).catch(() => {});
    }
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "notification.broadcast",
      entityType: "system",
      entityId: audience,
      metadata: { count: users.length, title },
    });
    return NextResponse.json({ ok: true, count: users.length });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
