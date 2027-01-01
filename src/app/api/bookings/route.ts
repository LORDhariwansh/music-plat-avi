import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { getClientIp, hashIdentifier, requireApiUser } from "@/lib/auth/session";
import { evaluateDemoEligibility } from "@/lib/services/demoPolicy";
import { createCheckoutIntent, signSandboxWebhook } from "@/lib/providers/payments";
import { convertCents, normalizeEmailForAbuseCheck } from "@/lib/utils";
import { logAudit } from "@/lib/security/audit";
import { dispatchNotification } from "@/lib/providers/notifications";

const CreateBookingSchema = z.object({
  teacherId: z.string().min(1),
  mode: z.enum(["private", "group"]).default("private"),
  groupClassId: z.string().optional(),
  isDemo: z.boolean().default(false),
  scheduledStartUtc: z.string().min(10),
  durationMins: z.number().int().min(15).max(180).default(60),
  instrument: z.string().min(1),
  title: z.string().max(160).optional(),
  studentTimezone: z.string().default("UTC"),
  currency: z.string().length(3).optional(),
  couponCode: z.string().max(40).optional(),
  idempotencyKey: z.string().min(8).max(120),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["student", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid booking request" },
      { status: 400 }
    );
  }
  const input = parsed.data;
  const db = getDb();
  const ip = getClientIp(req);

  // Strict server-side idempotency check (never charge or double-book twice!)
  const existingBooking = db
    .prepare("SELECT * FROM class_bookings WHERE idempotency_key = ?")
    .get(input.idempotencyKey) as Record<string, unknown> | undefined;
  if (existingBooking) {
    if (String(existingBooking.student_id) !== auth.user.id && auth.user.role !== "admin") {
      return NextResponse.json({ error: "Idempotency key conflict" }, { status: 409 });
    }
    const existingPay = db
      .prepare("SELECT * FROM payments WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(String(existingBooking.id));
    return NextResponse.json({
      idempotentReplay: true,
      booking: existingBooking,
      payment: existingPay || null,
    });
  }

  const teacher = db
    .prepare(
      `SELECT tp.*, u.full_name as teacher_name
       FROM teacher_profiles tp JOIN users u ON u.id = tp.user_id
       WHERE tp.user_id = ? AND tp.is_published = 1 AND tp.is_verified = 1`
    )
    .get(input.teacherId) as Record<string, unknown> | undefined;
  if (!teacher) {
    return NextResponse.json({ error: "Verified teacher not found" }, { status: 404 });
  }

  const currencies = db
    .prepare("SELECT code, symbol, fx_rate_to_usd, tax_label, default_tax_pct FROM currencies WHERE is_active = 1")
    .all() as { code: string; symbol: string; fx_rate_to_usd: number; tax_label: string; default_tax_pct: number }[];
  const targetCurrency = (input.currency || auth.user.preferred_currency || String(teacher.currency)).toUpperCase();
  const targetCurrRow = currencies.find((c) => c.code === targetCurrency) || currencies[0];

  // Determine base price from authoritative DB records (NEVER trust client price!)
  let basePriceCents = Number(teacher.hourly_rate_cents);
  let roomId = newId("room");
  let title = input.title?.trim() || `${input.instrument} lesson with ${String(teacher.teacher_name)}`;
  let durationMins = input.durationMins;
  let scheduledStartUtc = input.scheduledStartUtc;

  if (input.mode === "group") {
    if (!input.groupClassId) {
      return NextResponse.json({ error: "groupClassId is required for group bookings" }, { status: 400 });
    }
    const gc = db
      .prepare("SELECT * FROM group_classes WHERE id = ? AND status = 'scheduled'")
      .get(input.groupClassId) as Record<string, unknown> | undefined;
    if (!gc) {
      return NextResponse.json({ error: "Group class not found or unavailable" }, { status: 404 });
    }
    const enrolled = (
      db
        .prepare("SELECT COUNT(*) as c FROM class_participants WHERE room_id = ? AND role_in_room = 'student'")
        .get(String(gc.room_id)) as { c: number }
    ).c;
    if (enrolled >= Number(gc.max_students)) {
      return NextResponse.json({ error: "Group class is at full capacity" }, { status: 409 });
    }
    roomId = `${String(gc.room_id)}_${auth.user.id.slice(-6)}_${Date.now().toString(36).slice(-3)}`;
    basePriceCents = convertCents(Number(gc.price_cents), String(gc.currency), targetCurrRow.code, currencies);
    title = String(gc.title);
    durationMins = Number(gc.duration_mins);
    scheduledStartUtc = String(gc.scheduled_start_utc);
  } else if (input.isDemo) {
    basePriceCents = convertCents(Number(teacher.demo_price_cents), String(teacher.currency), targetCurrRow.code, currencies);
    title = `Intro Demo (${input.instrument}) with ${String(teacher.teacher_name)}`;
    durationMins = 30;
  } else {
    basePriceCents = convertCents(Number(teacher.hourly_rate_cents), String(teacher.currency), targetCurrRow.code, currencies);
  }

  // Server-side Free Demo eligibility enforcement
  let isFreeDemo = false;
  let demoCheck = null;
  if (input.isDemo && input.mode === "private") {
    demoCheck = evaluateDemoEligibility(db, {
      studentId: auth.user.id,
      email: auth.user.email,
      phoneE164: auth.user.phone_e164,
      ip,
    });
    if (demoCheck.eligibleForFreeDemo) {
      isFreeDemo = true;
      basePriceCents = 0;
    } else if (demoCheck.isDuplicateIdentityFlagged) {
      db.prepare(`
        INSERT INTO demo_eligibility (id, student_id, normalized_email, phone_hash, device_ip_hash, is_blocked_duplicate, block_reason)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `).run(
        newId("del"),
        auth.user.id,
        normalizeEmailForAbuseCheck(auth.user.email),
        auth.user.phone_e164 ? hashIdentifier(auth.user.phone_e164) : null,
        hashIdentifier(ip),
        demoCheck.reason
      );
      logAudit({
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "demo.duplicate_blocked",
        entityType: "user",
        entityId: auth.user.id,
        metadata: { reason: demoCheck.reason },
        ip,
      });
    }
  }

  // Apply coupon server-side if not free
  let discountCents = 0;
  let appliedCoupon: string | null = null;
  if (!isFreeDemo && input.couponCode?.trim()) {
    const code = input.couponCode.trim().toUpperCase();
    const coupon = db
      .prepare("SELECT * FROM coupons WHERE code = ? AND is_active = 1")
      .get(code) as
      | {
          code: string;
          discount_pct: number | null;
          discount_flat_cents: number | null;
          currency: string;
          max_redemptions: number;
          redemptions_used: number;
          expires_at: string | null;
        }
      | undefined;
    const validExpiry = !coupon?.expires_at || new Date(coupon.expires_at).getTime() > Date.now();
    if (coupon && validExpiry && coupon.redemptions_used < coupon.max_redemptions) {
      if (coupon.discount_pct) {
        discountCents = Math.round(basePriceCents * (coupon.discount_pct / 100));
      } else if (coupon.discount_flat_cents) {
        discountCents = convertCents(coupon.discount_flat_cents, coupon.currency, targetCurrRow.code, currencies);
      }
      discountCents = Math.min(basePriceCents, Math.max(0, discountCents));
      appliedCoupon = coupon.code;
    }
  }

  const taxableBase = Math.max(0, basePriceCents - discountCents);
  const taxCents = isFreeDemo
    ? 0
    : Math.round(taxableBase * ((targetCurrRow.default_tax_pct || 0) / 100));
  const totalCents = taxableBase + taxCents;

  const bookingId = newId("bkg");
  const paymentId = newId("pay");

  // Prepare payment intent BEFORE reserving the slot so a missing payment gateway
  // never leaves an orphaned pending_payment booking holding the teacher's slot.
  let intent: Awaited<ReturnType<typeof createCheckoutIntent>> | null = null;
  if (!isFreeDemo) {
    try {
      intent = await createCheckoutIntent({
        paymentId,
        idempotencyKey: `pay_${input.idempotencyKey}`,
        amountCents: totalCents,
        currency: targetCurrRow.code,
        description: title,
        customerEmail: auth.user.email,
        countryCode: auth.user.country_code,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Payment processor is currently unavailable.",
        },
        { status: 503 }
      );
    }
  }

  // Transactional creation with double-booking overlap prevention
  db.exec("BEGIN IMMEDIATE");
  try {
    if (input.mode === "private") {
      const startMs = new Date(scheduledStartUtc).getTime();
      const endMs = startMs + durationMins * 60_000;
      if (Number.isNaN(startMs)) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "Invalid scheduledStartUtc timestamp" }, { status: 400 });
      }
      const existingSlots = db
        .prepare(
          `SELECT id, scheduled_start_utc, duration_mins
           FROM class_bookings
           WHERE teacher_id = ? AND status IN ('pending_payment','confirmed','in_progress')`
        )
        .all(input.teacherId) as { id: string; scheduled_start_utc: string; duration_mins: number }[];
      const hasConflict = existingSlots.some((s) => {
        const sStart = new Date(s.scheduled_start_utc).getTime();
        const sEnd = sStart + Number(s.duration_mins || 60) * 60_000;
        return startMs < sEnd && endMs > sStart;
      });
      if (hasConflict) {
        db.exec("ROLLBACK");
        return NextResponse.json(
          { error: "That time slot is already booked for this teacher. Please pick another time." },
          { status: 409 }
        );
      }
    }

    db.prepare(`
      INSERT INTO class_bookings (
        id, room_id, mode, teacher_id, student_id, group_class_id, instrument, title,
        is_demo, is_free_demo, scheduled_start_utc, duration_mins, student_timezone,
        teacher_timezone, status, price_cents, currency, idempotency_key, meeting_provider
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'webrtc_mesh')
    `).run(
      bookingId,
      roomId,
      input.mode,
      input.teacherId,
      auth.user.id,
      input.groupClassId || null,
      input.instrument,
      title,
      input.isDemo ? 1 : 0,
      isFreeDemo ? 1 : 0,
      scheduledStartUtc,
      durationMins,
      input.studentTimezone,
      String(teacher.timezone),
      isFreeDemo ? "confirmed" : "pending_payment",
      totalCents,
      targetCurrRow.code,
      input.idempotencyKey
    );

    if (isFreeDemo) {
      // Mark free demo consumed atomically
      db.prepare(`
        UPDATE trial_records
        SET free_demos_used = free_demos_used + 1,
            status = CASE WHEN free_demos_used + 1 >= free_demos_allowed THEN 'exhausted' ELSE 'active' END
        WHERE student_id = ?
      `).run(auth.user.id);

      db.prepare(`
        INSERT INTO demo_eligibility (id, student_id, normalized_email, phone_hash, device_ip_hash, booking_id, is_blocked_duplicate)
        VALUES (?, ?, ?, ?, ?, ?, 0)
      `).run(
        newId("del"),
        auth.user.id,
        normalizeEmailForAbuseCheck(auth.user.email),
        auth.user.phone_e164 ? hashIdentifier(auth.user.phone_e164) : null,
        hashIdentifier(ip),
        bookingId
      );

      db.prepare(`
        INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status)
        VALUES (?, ?, ?, 'student', 'admitted')
      `).run(newId("prt"), roomId, auth.user.id);
      db.prepare(`
        INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status)
        VALUES (?, ?, ?, 'host', 'admitted')
      `).run(newId("prt"), roomId, input.teacherId);

      db.prepare(`
        INSERT INTO payments (
          id, idempotency_key, student_id, teacher_id, booking_id, purpose, provider,
          subtotal_cents, discount_cents, tax_cents, total_cents, currency, status, confirmed_at
        ) VALUES (?, ?, ?, ?, ?, 'demo', 'free_trial', 0, 0, 0, 0, ?, 'succeeded', datetime('now'))
      `).run(newId("pay"), `free_${input.idempotencyKey}`, auth.user.id, input.teacherId, bookingId, targetCurrRow.code);
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  if (isFreeDemo) {
    logAudit({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "booking.free_demo_confirmed",
      entityType: "class_booking",
      entityId: bookingId,
      metadata: { teacherId: input.teacherId, roomId },
      ip,
    });
    dispatchNotification({
      userId: auth.user.id,
      category: "booking",
      title: "Free introductory demo confirmed",
      body: `Your free demo with ${String(teacher.teacher_name)} is scheduled.`,
      linkUrl: `/classroom/${roomId}`,
    }).catch(() => {});
    dispatchNotification({
      userId: input.teacherId,
      category: "booking",
      title: "New introductory demo booked",
      body: `${auth.user.full_name} booked a free intro demo.`,
      linkUrl: "/teacher/dashboard?tab=classes",
    }).catch(() => {});

    const booking = db.prepare("SELECT * FROM class_bookings WHERE id = ?").get(bookingId);
    return NextResponse.json({
      booking,
      isFreeDemo: true,
      demoCheck,
      paymentRequired: false,
      payment: null,
    }, { status: 201 });
  }

  // Paid booking: record pending payment row and checkout intent (booking NOT released until webhook!)
  if (!intent) {
    return NextResponse.json({ error: "Payment intent unavailable." }, { status: 503 });
  }

  db.prepare(`
    INSERT INTO payments (
      id, idempotency_key, student_id, teacher_id, booking_id, purpose, provider,
      provider_payment_id, subtotal_cents, discount_cents, tax_cents, total_cents,
      currency, coupon_code, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    paymentId,
    `pay_${input.idempotencyKey}`,
    auth.user.id,
    input.teacherId,
    bookingId,
    input.isDemo ? "demo" : input.mode === "group" ? "group_pass" : "single_lesson",
    intent.provider,
    intent.providerPaymentId,
    basePriceCents,
    discountCents,
    taxCents,
    totalCents,
    targetCurrRow.code,
    appliedCoupon
  );

  // For dev sandbox confirmation UX, return signed webhook test payload ONLY when sandbox is active
  let sandboxWebhookToken: string | undefined;
  if (intent.provider === "sandbox") {
    const sampleBody = JSON.stringify({
      eventId: `evt_${paymentId}`,
      eventType: "payment.succeeded",
      paymentId,
      succeeded: true,
    });
    sandboxWebhookToken = signSandboxWebhook(sampleBody);
  }

  const booking = db.prepare("SELECT * FROM class_bookings WHERE id = ?").get(bookingId);
  return NextResponse.json({
    booking,
    isFreeDemo: false,
    demoCheck,
    paymentRequired: true,
    payment: {
      id: paymentId,
      subtotal_cents: basePriceCents,
      discount_cents: discountCents,
      tax_cents: taxCents,
      tax_label: targetCurrRow.tax_label,
      total_cents: totalCents,
      currency: targetCurrRow.code,
      coupon_code: appliedCoupon,
      status: "pending",
      ...intent,
      sandboxWebhookToken,
    },
  }, { status: 201 });
}
