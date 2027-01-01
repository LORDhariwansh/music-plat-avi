"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarBlank,
  CheckCircle,
  Clock,
  Globe,
  ShieldCheck,
  Star,
  Tag,
  Users,
  VideoCamera,
  WarningCircle,
} from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ColorBadge, ConfettiBurst, MusicianAvatar } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { formatDateTimeInTz, formatMoney } from "@/lib/utils";

interface TeacherDetail {
  user_id: string;
  slug: string;
  full_name: string;
  headline: string;
  bio: string;
  country_code: string;
  timezone: string;
  intro_video_url: string | null;
  instruments: string[];
  genres: string[];
  languages: string[];
  skill_levels_taught: string[];
  experience_years: number;
  teaching_format: string;
  currency: string;
  hourly_rate_cents: number;
  demo_price_cents: number;
  max_group_size: number;
  avg_rating: number;
  review_count: number;
  total_students: number;
  total_lessons_taught: number;
  response_time_label: string;
}

export default function TeacherProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, demoEligibility, displayPrice, currency, timezone, refreshAuth } = useApp();

  const [teacher, setTeacher] = useState<TeacherDetail | null>(null);
  const [qualifications, setQualifications] = useState<{ id: string; title: string; institution: string; year_awarded: number; verified_status: string }[]>([]);
  const [slots, setSlots] = useState<{ startUtc: string; durationMins: number }[]>([]);
  const [reviews, setReviews] = useState<{ id: string; student_name: string; rating: number; comment: string; created_at: string }[]>([]);
  const [packages, setPackages] = useState<{ id: string; title: string; description: string; credits_count: number; price_cents: number; currency: string; kind: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confetti, setConfetti] = useState(false);

  const [bookingType, setBookingType] = useState<"demo" | "regular">("demo");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [selectedInstrument, setSelectedInstrument] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<{
    booking: { id: string; room_id: string; status: string; is_free_demo: number };
    isFreeDemo: boolean;
    demoCheck?: { reason: string };
    paymentRequired: boolean;
    payment?: {
      id: string;
      subtotal_cents: number;
      discount_cents: number;
      tax_cents: number;
      tax_label?: string;
      total_cents: number;
      currency: string;
      provider: string;
      notice?: string;
      clientAction?: string;
    } | null;
  } | null>(null);
  const [bookingError, setBookingError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const fireConfetti = () => {
    setConfetti(true);
    setTimeout(() => setConfetti(false), 1200);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/teachers/${encodeURIComponent(params.id)}`);
      if (!res.ok) {
        setError("Instructor profile not found or not yet approved.");
        return;
      }
      const data = await res.json();
      setTeacher(data.teacher);
      setQualifications(data.qualifications || []);
      setSlots(data.upcomingSlots || []);
      setReviews(data.reviews || []);
      setPackages(data.packages || []);
      if (data.upcomingSlots?.[0]) setSelectedSlot(data.upcomingSlots[0].startUtc);
      if (data.teacher?.instruments?.[0]) setSelectedInstrument(data.teacher.instruments[0]);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => { load(); }, [load]);

  const submitBooking = async () => {
    if (!user) { router.push("/auth/login"); return; }
    if (!teacher || !selectedSlot) return;
    setSubmitting(true);
    setBookingError("");
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: teacher.user_id,
          mode: "private",
          isDemo: bookingType === "demo",
          scheduledStartUtc: selectedSlot,
          durationMins: bookingType === "demo" ? 30 : 60,
          instrument: selectedInstrument || teacher.instruments[0] || "guitar",
          studentTimezone: timezone,
          currency,
          couponCode: couponCode.trim() || undefined,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setBookingError(data.error || "Could not create booking"); return; }
      setBookingResult(data);
      if (data.isFreeDemo) {
        fireConfetti();
        await refreshAuth();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmSandboxPayment = async (outcome: "succeed" | "fail") => {
    if (!bookingResult?.payment?.id) return;
    setSubmitting(true);
    setBookingError("");
    try {
      const res = await fetch("/api/payments/sandbox-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: bookingResult.payment.id, outcome }),
      });
      const data = await res.json();
      if (!res.ok) { setBookingError(data.error || "Payment verification failed"); return; }
      if (outcome === "succeed") {
        fireConfetti();
        setBookingResult((prev) =>
          prev
            ? {
                ...prev,
                booking: { ...prev.booking, status: "confirmed" },
                paymentRequired: false,
                payment: prev.payment ? ({ ...prev.payment, status: "succeeded" } as typeof prev.payment) : null,
              }
            : null
        );
        await refreshAuth();
      } else {
        setBookingError("Sandbox payment declined — booking remains unpaid (pending_payment).");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetBooking = () => {
    setBookingResult(null);
    setBookingError("");
    setIdempotencyKey(`idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
        <SiteHeader />
        <div className="max-w-6xl mx-auto w-full px-4 py-12 space-y-4">
          <div className="h-48 rounded-3xl bg-white border border-[#EDE3D5] animate-pulse" />
          <div className="h-64 rounded-3xl bg-white border border-[#EDE3D5] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !teacher) {
    return (
      <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
        <SiteHeader />
        <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#29243A]">{error || "Teacher not found"}</h1>
          <Link href="/teachers" className="inline-block px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold">Back to marketplace</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F1]">
      <ConfettiBurst active={confetti} />
      <SiteHeader />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 pb-24 lg:pb-12">
        <Link href="/teachers" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#5030AD] hover:underline mb-6">
          <ArrowLeft size={16} /> Back to marketplace
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-6">
            {/* Creative Artist Hero Card */}
            <section className="rounded-3xl overflow-hidden bg-white border border-[#EDE3D5] shadow-card-soft">
              <div className="bg-gradient-to-r from-[#5030AD] via-[#7954E8] to-[#FF7185] px-6 sm:px-8 pt-8 pb-6 text-white flex flex-col sm:flex-row sm:items-center gap-5">
                <MusicianAvatar name={teacher.full_name} size="xl" />
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{teacher.full_name}</h1>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-xs font-extrabold">
                      <CheckCircle size={14} weight="fill" /> Verified Artist
                    </span>
                  </div>
                  <p className="text-white/90 font-medium text-sm">{teacher.headline}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-white/85 pt-1">
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-[#FFD45C]">
                      <Star size={14} weight="fill" /> {teacher.review_count > 0 ? `${teacher.avg_rating.toFixed(2)} (${teacher.review_count} reviews)` : "New educator"}
                    </span>
                    <span className="inline-flex items-center gap-1"><Globe size={14} /> {teacher.country_code} · {teacher.timezone}</span>
                    <span className="inline-flex items-center gap-1"><Users size={14} /> {teacher.total_students} students</span>
                    <span className="inline-flex items-center gap-1"><Clock size={14} /> Replies {teacher.response_time_label}</span>
                  </div>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                {teacher.intro_video_url && (
                  <div className="rounded-2xl overflow-hidden bg-[#141024] border border-[#362B5C]">
                    <video src={teacher.intro_video_url} controls preload="metadata" className="w-full max-h-[300px] object-cover" />
                    <div className="px-4 py-2 bg-[#1D1733] text-[#E6DCFF] text-xs font-semibold flex items-center gap-2">
                      <VideoCamera size={14} className="text-[#42D6C3]" /> Introduction & studio preview
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h2 className="font-display text-lg font-extrabold text-[#29243A]">About {teacher.full_name.split(" ")[0]}</h2>
                  <p className="text-sm text-[#584F6E] leading-relaxed whitespace-pre-line">{teacher.bio}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#F4ECE1]">
                  <div>
                    <div className="text-xs font-bold uppercase text-[#786F8C] mb-1.5">Instruments</div>
                    <div className="flex flex-wrap gap-1.5">{teacher.instruments.map((i) => <ColorBadge key={i} variant="purple" className="capitalize">{i}</ColorBadge>)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase text-[#786F8C] mb-1.5">Genres</div>
                    <div className="flex flex-wrap gap-1.5">{teacher.genres.map((g) => <ColorBadge key={g} variant="coral">{g}</ColorBadge>)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase text-[#786F8C] mb-1.5">Languages</div>
                    <div className="flex flex-wrap gap-1.5">{teacher.languages.map((l) => <ColorBadge key={l} variant="sky" className="font-mono uppercase">{l}</ColorBadge>)}</div>
                  </div>
                </div>
              </div>
            </section>

            {/* Qualifications */}
            <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#29243A] flex items-center gap-2">
                <ShieldCheck size={22} className="text-[#0F9D8C]" weight="duotone" /> Verified qualifications
              </h2>
              <div className="divide-y divide-[#F4ECE1]">
                {qualifications.map((q) => (
                  <div key={q.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-bold text-sm text-[#29243A]">{q.title}</div>
                      <div className="text-xs text-[#786F8C]">{q.institution} {q.year_awarded ? `· ${q.year_awarded}` : ""}</div>
                    </div>
                    <ColorBadge variant="turquoise" className="capitalize">{q.verified_status}</ColorBadge>
                  </div>
                ))}
              </div>
            </section>

            {/* Packages */}
            {packages.length > 0 && (
              <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
                <h2 className="font-display text-lg font-extrabold text-[#29243A]">Lesson packages & passes</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {packages.map((p) => (
                    <div key={p.id} className="rounded-2xl border border-[#DFD5FF] bg-[#FFF9F1] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <ColorBadge variant="purple" className="uppercase">{p.kind.replace(/_/g, " ")}</ColorBadge>
                        <span className="font-mono font-extrabold text-[#29243A]">{displayPrice(p.price_cents, p.currency)}</span>
                      </div>
                      <div className="font-display font-bold text-sm text-[#29243A]">{p.title}</div>
                      <p className="text-xs text-[#584F6E]">{p.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Reviews */}
            <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#29243A]">Student reviews ({reviews.length})</h2>
              {reviews.length === 0 ? (
                <p className="text-sm text-[#786F8C]">No reviews yet. Be the first to rate a completed lesson.</p>
              ) : (
                <div className="divide-y divide-[#F4ECE1]">
                  {reviews.map((r) => (
                    <div key={r.id} className="py-4 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-[#29243A]">{r.student_name}</span>
                        <ColorBadge variant="yellow" className="font-mono">
                          <Star size={12} weight="fill" className="text-[#F59E0B]" /> {r.rating}.0
                        </ColorBadge>
                      </div>
                      <p className="text-sm text-[#584F6E]">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Sticky Booking Drawer */}
          <aside className="lg:col-span-4 lg:sticky lg:top-[88px]">
            <div className="rounded-3xl bg-white border border-[#DFD5FF] shadow-music p-6 space-y-5">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-3xl font-display font-extrabold font-mono text-[#29243A]">
                    {displayPrice(teacher.hourly_rate_cents, teacher.currency)}
                  </span>
                  <span className="text-xs text-[#786F8C]"> / 60 min</span>
                </div>
                <ColorBadge variant="purple" className="font-mono">
                  Demo {displayPrice(teacher.demo_price_cents, teacher.currency)}
                </ColorBadge>
              </div>

              {user?.role === "student" && demoEligibility && (
                <div className={`rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                  demoEligibility.eligibleForFreeDemo
                    ? "bg-[#E6FBF8] border-[#A7ECE3] text-[#0E6E63]"
                    : "bg-[#FFF6D6] border-[#FFE08A] text-[#805B00]"
                }`}>
                  <div className="font-extrabold">
                    {demoEligibility.eligibleForFreeDemo ? "1 Free Intro Demo Available!" : "Free Demo Used — Paid Demo Rate Applies"}
                  </div>
                  <div className="mt-0.5">{demoEligibility.reason}</div>
                </div>
              )}

              {user?.role === "teacher" ? (
                <div className="rounded-2xl bg-[#FFF9F1] border border-[#EDE3D5] p-4 text-sm text-[#584F6E] space-y-3">
                  <p className="font-semibold text-[#29243A]">You are signed in as a teacher.</p>
                  <p className="text-xs">Student demo booking is disabled for educator accounts.</p>
                  <Link href="/teacher/dashboard" className="block w-full text-center py-2.5 rounded-full bg-[#29243A] text-[#42D6C3] text-xs font-bold">
                    Return to Teacher Studio
                  </Link>
                </div>
              ) : !bookingResult ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#F2EDFF]">
                    <button type="button" onClick={() => setBookingType("demo")} className={`py-2 rounded-full text-xs font-bold cursor-pointer transition ${bookingType === "demo" ? "bg-[#7954E8] text-white shadow-xs" : "text-[#5030AD]"}`}>
                      Intro Demo (30m)
                    </button>
                    <button type="button" onClick={() => setBookingType("regular")} className={`py-2 rounded-full text-xs font-bold cursor-pointer transition ${bookingType === "regular" ? "bg-[#7954E8] text-white shadow-xs" : "text-[#5030AD]"}`}>
                      Private (60m)
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="bk-inst" className="block text-xs font-bold uppercase text-[#584F6E]">Instrument</label>
                    <select id="bk-inst" value={selectedInstrument} onChange={(e) => setSelectedInstrument(e.target.value)} className="w-full rounded-xl border border-[#DFD5FF] px-3 py-2.5 text-sm bg-white capitalize font-medium">
                      {teacher.instruments.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-[#584F6E] flex items-center gap-1.5">
                      <CalendarBlank size={14} className="text-[#7954E8]" /> Select slot ({timezone})
                    </label>
                    <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                      {slots.slice(0, 8).map((s) => (
                        <button
                          key={s.startUtc}
                          type="button"
                          onClick={() => setSelectedSlot(s.startUtc)}
                          className={`text-left px-3 py-2 rounded-xl border text-xs transition cursor-pointer ${
                            selectedSlot === s.startUtc
                              ? "border-[#7954E8] bg-[#F2EDFF] text-[#29243A] font-bold"
                              : "border-[#EDE3D5] hover:border-[#7954E8] text-[#584F6E]"
                          }`}
                        >
                          <div>{formatDateTimeInTz(s.startUtc, timezone)}</div>
                          <div className="text-[10px] font-mono text-[#786F8C] mt-0.5">
                            Teacher: {formatDateTimeInTz(s.startUtc, teacher.timezone)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="bk-coupon" className="text-xs font-bold uppercase text-[#584F6E] flex items-center gap-1">
                      <Tag size={13} className="text-[#FF7185]" /> Coupon code
                    </label>
                    <input id="bk-coupon" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="WELCOME15" className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono uppercase" />
                  </div>

                  {bookingError && (
                    <div className="flex items-start gap-2 rounded-xl border border-[#FFC8D0] bg-[#FFF0F2] px-3 py-2 text-xs text-[#C82A46]">
                      <WarningCircle size={16} className="shrink-0 mt-0.5" /> {bookingError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={submitBooking}
                    className="w-full py-3.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] disabled:opacity-60 text-white text-sm font-extrabold shadow-lg shadow-[#7954E8]/30 transition cursor-pointer active:scale-[0.98]"
                  >
                    {submitting
                      ? "Processing…"
                      : !user
                      ? "Sign in to book"
                      : bookingType === "demo"
                      ? demoEligibility?.eligibleForFreeDemo
                        ? "Book free intro demo 🎉"
                        : "Continue to paid demo"
                      : "Continue to booking"}
                  </button>
                  <p className="text-[11px] text-[#786F8C] text-center">
                    Final price, trial eligibility & taxes are verified server-side.
                  </p>
                </div>
              ) : bookingResult.paymentRequired && bookingResult.payment ? (
                <div className="space-y-4 animate-pop-in">
                  <div className="rounded-2xl bg-[#FFF9F1] border border-[#EDE3D5] p-4 space-y-2 text-sm">
                    <div className="font-display font-bold text-[#29243A]">Order Summary</div>
                    <div className="flex justify-between text-xs text-[#584F6E]"><span>Subtotal</span><span className="font-mono">{formatMoney(bookingResult.payment.subtotal_cents, bookingResult.payment.currency)}</span></div>
                    {bookingResult.payment.discount_cents > 0 && (
                      <div className="flex justify-between text-xs text-[#0F9D8C] font-semibold"><span>Coupon discount</span><span className="font-mono">-{formatMoney(bookingResult.payment.discount_cents, bookingResult.payment.currency)}</span></div>
                    )}
                    <div className="flex justify-between text-xs text-[#584F6E]"><span>{bookingResult.payment.tax_label || "Tax"}</span><span className="font-mono">{formatMoney(bookingResult.payment.tax_cents, bookingResult.payment.currency)}</span></div>
                    <div className="flex justify-between font-extrabold text-[#29243A] pt-2 border-t border-[#EDE3D5]"><span>Total due</span><span className="font-mono">{formatMoney(bookingResult.payment.total_cents, bookingResult.payment.currency)}</span></div>
                  </div>
                  {bookingResult.demoCheck && (
                    <p className="text-xs text-[#805B00] bg-[#FFF6D6] border border-[#FFE08A] rounded-xl p-2.5">{bookingResult.demoCheck.reason}</p>
                  )}
                  <div className="rounded-xl bg-[#141024] text-[#E6DCFF] p-3 text-[11px] leading-relaxed">
                    <strong className="text-[#FFD45C]">{bookingResult.payment.provider.toUpperCase()} MODE:</strong> {bookingResult.payment.notice}
                  </div>
                  {bookingError && <p className="text-xs text-[#C82A46] font-semibold">{bookingError}</p>}
                  <div className="flex flex-col gap-2">
                    <button type="button" disabled={submitting} onClick={() => confirmSandboxPayment("succeed")} className="w-full py-3 rounded-full bg-[#42D6C3] hover:bg-[#34C4B2] text-[#142F2C] text-sm font-extrabold cursor-pointer">
                      {submitting ? "Verifying webhook…" : "Complete Sandbox Payment"}
                    </button>
                    <button type="button" disabled={submitting} onClick={() => confirmSandboxPayment("fail")} className="w-full py-2 rounded-full border border-[#EDE3D5] text-[#584F6E] text-xs font-semibold cursor-pointer">
                      Simulate declined payment
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 animate-pop-in">
                  <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] p-4 text-[#0E6E63] space-y-1.5">
                    <div className="font-display font-extrabold text-lg flex items-center gap-1.5">
                      <CheckCircle size={20} weight="fill" />
                      {bookingResult.isFreeDemo ? "Free Demo Booked!" : "Lesson Confirmed!"}
                    </div>
                    <p className="text-xs font-mono">Room: {bookingResult.booking.room_id}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Link href={`/classroom/${bookingResult.booking.room_id}`} className="w-full text-center py-3 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-sm font-bold">
                      Enter Live Studio
                    </Link>
                    <Link href="/student/dashboard" className="w-full text-center py-2.5 rounded-full border border-[#DFD5FF] text-[#5030AD] text-xs font-bold">
                      View in Student Dashboard
                    </Link>
                    <button type="button" onClick={resetBooking} className="text-xs font-bold text-[#7954E8] underline cursor-pointer">Book another slot</button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
