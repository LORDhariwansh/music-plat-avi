import crypto from "node:crypto";
import { getDb, newId } from "@/lib/db/client";
import { getDemoPolicy } from "./demoPolicy";
import { dispatchNotification } from "@/lib/providers/notifications";
import { logAudit } from "@/lib/security/audit";

export interface SettlementResult {
  alreadyProcessed: boolean;
  paymentId: string;
  bookingId: string | null;
  status: string;
}

/**
 * Atomically settles a payment ONLY after verified server webhook / confirmation.
 * Records idempotent payment_event, computes platform commission, and releases booking.
 */
export function settleConfirmedPayment(params: {
  paymentId: string;
  provider: string;
  eventId: string;
  eventType: string;
  signatureVerified: boolean;
  payload: Record<string, unknown>;
  succeeded: boolean;
  failureReason?: string;
}): SettlementResult {
  const db = getDb();

  const existingEvent = db
    .prepare("SELECT id FROM payment_events WHERE event_id = ?")
    .get(params.eventId);

  const payment = db
    .prepare("SELECT * FROM payments WHERE id = ?")
    .get(params.paymentId) as Record<string, unknown> | undefined;

  if (!payment) {
    throw new Error(`Payment not found: ${params.paymentId}`);
  }

  if (existingEvent || payment.status === "succeeded") {
    return {
      alreadyProcessed: true,
      paymentId: params.paymentId,
      bookingId: payment.booking_id ? String(payment.booking_id) : null,
      status: String(payment.status),
    };
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`
      INSERT INTO payment_events (id, payment_id, provider, event_id, event_type, signature_verified, payload_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      newId("pevt"),
      params.paymentId,
      params.provider,
      params.eventId,
      params.eventType,
      params.signatureVerified ? 1 : 0,
      JSON.stringify(params.payload)
    );

    if (!params.succeeded) {
      db.prepare(`
        UPDATE payments SET status = 'failed', failure_reason = ? WHERE id = ?
      `).run(params.failureReason || "Payment declined or cancelled", params.paymentId);
      db.exec("COMMIT");
      return {
        alreadyProcessed: false,
        paymentId: params.paymentId,
        bookingId: payment.booking_id ? String(payment.booking_id) : null,
        status: "failed",
      };
    }

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE payments SET status = 'succeeded', confirmed_at = ? WHERE id = ?
    `).run(nowIso, params.paymentId);

    const bookingId = payment.booking_id ? String(payment.booking_id) : null;
    if (bookingId) {
      db.prepare(`
        UPDATE class_bookings SET status = 'confirmed', updated_at = ? WHERE id = ?
      `).run(nowIso, bookingId);

      const booking = db
        .prepare("SELECT room_id, student_id, teacher_id, group_class_id, title FROM class_bookings WHERE id = ?")
        .get(bookingId) as
        | { room_id: string; student_id: string; teacher_id: string; group_class_id: string | null; title: string }
        | undefined;

      if (booking) {
        const targetRoom = booking.group_class_id
          ? (db.prepare("SELECT room_id FROM group_classes WHERE id = ?").get(booking.group_class_id) as { room_id: string } | undefined)?.room_id || booking.room_id
          : booking.room_id;

        db.prepare(`
          INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status)
          VALUES (?, ?, ?, 'student', 'admitted')
        `).run(newId("prt"), targetRoom, booking.student_id);

        db.prepare(`
          INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status)
          VALUES (?, ?, ?, 'host', 'admitted')
        `).run(newId("prt"), targetRoom, booking.teacher_id);

        // If paid demo booking, mark trial_records demo count NOT incremented for free demo
        // (free demo count only increments when is_free_demo = 1 inside booking transaction).
      }
    }

    // Platform commission calculation
    const teacherId = payment.teacher_id ? String(payment.teacher_id) : null;
    const subtotalCents = Number(payment.subtotal_cents || 0);
    const discountCents = Number(payment.discount_cents || 0);
    const grossForSplit = Math.max(0, subtotalCents - discountCents);
    if (teacherId && grossForSplit > 0) {
      const policy = getDemoPolicy(db);
      const commissionCents = Math.round(
        grossForSplit * (policy.platform_commission_pct / 100)
      );
      const netCents = grossForSplit - commissionCents;
      db.prepare(`
        INSERT OR IGNORE INTO platform_commissions (
          id, payment_id, teacher_id, gross_cents, commission_pct, commission_cents, teacher_net_cents, currency
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        newId("com"),
        params.paymentId,
        teacherId,
        grossForSplit,
        policy.platform_commission_pct,
        commissionCents,
        netCents,
        String(payment.currency || "USD")
      );
    }

    // If package purchase, create active subscription/credits
    if (payment.package_id) {
      const pkg = db
        .prepare("SELECT * FROM packages WHERE id = ?")
        .get(String(payment.package_id)) as
        | { id: string; teacher_id: string | null; credits_count: number; billing_interval: string }
        | undefined;
      if (pkg) {
        db.prepare(`
          INSERT INTO subscriptions (
            id, student_id, package_id, teacher_id, status, credits_remaining, current_period_end, provider_subscription_id
          ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?)
        `).run(
          newId("sub"),
          String(payment.student_id),
          pkg.id,
          pkg.teacher_id,
          pkg.credits_count,
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          `sub_${crypto.randomBytes(5).toString("hex")}`
        );
      }
    }

    // Increment coupon redemption if used
    if (payment.coupon_code) {
      db.prepare("UPDATE coupons SET redemptions_used = redemptions_used + 1 WHERE code = ?").run(
        String(payment.coupon_code)
      );
    }

    db.exec("COMMIT");

    logAudit({
      actorId: String(payment.student_id),
      actorRole: "system",
      action: "payment.settled",
      entityType: "payment",
      entityId: params.paymentId,
      metadata: {
        provider: params.provider,
        totalCents: payment.total_cents,
        currency: payment.currency,
        bookingId,
      },
    });

    dispatchNotification({
      userId: String(payment.student_id),
      category: "payment",
      title: "Payment confirmed",
      body: `Your booking payment (${String(payment.currency)} ${(Number(payment.total_cents) / 100).toFixed(2)}) is confirmed.`,
      linkUrl: "/student/dashboard?tab=billing",
    }).catch(() => {});

    if (teacherId) {
      dispatchNotification({
        userId: teacherId,
        category: "booking",
        title: "New confirmed lesson booking",
        body: "A student completed payment for an upcoming lesson.",
        linkUrl: "/teacher/dashboard?tab=classes",
      }).catch(() => {});
    }

    return {
      alreadyProcessed: false,
      paymentId: params.paymentId,
      bookingId,
      status: "succeeded",
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
