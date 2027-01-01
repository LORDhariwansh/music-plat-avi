"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarBlank,
  ChalkboardTeacher,
  CheckCircle,
  CurrencyDollar,
  Notebook,
  Plus,
  Users,
  VideoCamera,
} from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import {
  ColorBadge,
  FloatingMusicNotes,
  JoyStatCard,
  MusicianAvatar,
  PageSkeleton,
  StatusPill,
} from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { formatDateTimeInTz, formatMoney } from "@/lib/utils";
import { INSTRUMENT_CATALOG } from "@/lib/config/brand";

type TeacherTab = "overview" | "schedule" | "students" | "earnings" | "profile";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function TeacherDashboardPage() {
  const { user, loadingAuth, timezone } = useApp();
  const [tab, setTab] = useState<TeacherTab>("overview");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  const [classMode, setClassMode] = useState<"group" | "private">("group");
  const [classTitle, setClassTitle] = useState("");
  const [classInstrument, setClassInstrument] = useState("guitar");
  const [classStart, setClassStart] = useState(() => new Date(Date.now() + 2 * 24 * 3600_000).toISOString().slice(0, 16));
  const [classMax, setClassMax] = useState(8);
  const [classPrice, setClassPrice] = useState(25);
  const [classStudentId, setClassStudentId] = useState("");

  const [avlDay, setAvlDay] = useState(1);
  const [avlStart, setAvlStart] = useState("10:00");
  const [avlEnd, setAvlEnd] = useState("18:00");

  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [hourlyMajor, setHourlyMajor] = useState(55);
  const [demoMajor, setDemoMajor] = useState(15);
  const [maxGroup, setMaxGroup] = useState(8);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/teacher/dashboard", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
        if (d.profile) {
          setHeadline(d.profile.headline || "");
          setBio(d.profile.bio || "");
          setHourlyMajor(Math.round((d.profile.hourly_rate_cents || 5000) / 100));
          setDemoMajor(Math.round((d.profile.demo_price_cents || 1500) / 100));
          setMaxGroup(d.profile.max_group_size || 8);
        }
        if (d.students?.[0]) setClassStudentId(d.students[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!loadingAuth && user) load();
    if (!loadingAuth && !user) setLoading(false);
  }, [loadingAuth, user, load]);

  const notify = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };

  const createClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/teacher/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: classMode, title: classTitle, instrument: classInstrument,
        scheduledStartUtc: new Date(classStart).toISOString(),
        maxStudents: classMax, priceUsd: classPrice, currency: "USD",
        studentId: classMode === "private" ? classStudentId : undefined,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(classMode === "group" ? "Group workshop published to marketplace!" : "Private lesson scheduled!");
      setClassTitle("");
      load();
    } else notify(d.error || "Could not create class");
  };

  const addAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/teacher/availability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dayOfWeek: avlDay, startTimeLocal: avlStart, endTimeLocal: avlEnd }),
    });
    if (res.ok) { notify("Availability window added"); load(); }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/teacher/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ headline, bio, hourlyRateMajor: hourlyMajor, demoPriceMajor: demoMajor, maxGroupSize: maxGroup, teachingFormat: "both", timezone }),
    });
    if (res.ok) { notify("Artist profile & pricing saved"); load(); }
  };

  const gradeSubmission = async (subId: string) => {
    const feedback = feedbackMap[subId] || "Solid consistency! Keep working with the metronome.";
    const res = await fetch(`/api/teacher/submissions/${subId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedback, score: 5 }),
    });
    if (res.ok) { notify("Feedback sent to student!"); load(); }
  };

  if (loadingAuth || loading) return <div className="min-h-screen bg-[#FFF9F1] flex flex-col"><SiteHeader /><PageSkeleton /></div>;

  if (!user || !["teacher", "admin"].includes(user.role)) {
    return (
      <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
        <SiteHeader />
        <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
          <div className="text-4xl">🎸</div>
          <h1 className="font-display text-2xl font-extrabold text-[#29243A]">Educator Studio</h1>
          <p className="text-sm text-[#584F6E]">Only approved instructors can access the teaching studio.</p>
          <div className="flex justify-center gap-3">
            <Link href="/apply-teacher" className="px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold">Apply to teach</Link>
            <Link href="/auth/login" className="px-5 py-2.5 rounded-full border border-[#DFD5FF] text-sm font-bold text-[#5030AD]">Sign in</Link>
          </div>
        </div>
      </div>
    );
  }

  const bookings = (data?.bookings || []) as Record<string, unknown>[];
  const groupClasses = (data?.groupClasses || []) as Record<string, unknown>[];
  const availability = (data?.availability || []) as Record<string, unknown>[];
  const students = (data?.students || []) as Record<string, unknown>[];
  const summaries = (data?.summaries || []) as Record<string, unknown>[];
  const submissions = (data?.submissions || []) as Record<string, unknown>[];
  const attendance = (data?.attendance || []) as Record<string, unknown>[];
  const earnings = (data?.earnings || { currency: "USD", totalGrossCents: 0, totalCommissionCents: 0, totalNetCents: 0, eligiblePayoutCents: 0, commissions: [], payouts: [] }) as {
    currency: string; totalGrossCents: number; totalCommissionCents: number; totalNetCents: number; paidOutCents: number; eligiblePayoutCents: number; commissions: Record<string, unknown>[]; payouts: Record<string, unknown>[];
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 pb-24 lg:pb-12 space-y-6">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#29243A] via-[#5030AD] to-[#7954E8] p-6 sm:p-8 text-white shadow-music">
          <FloatingMusicNotes />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <MusicianAvatar name={user.full_name} size="lg" />
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-[11px] font-extrabold uppercase">
                  <CheckCircle size={13} weight="fill" /> Verified Educator Studio
                </span>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">{user.full_name}</h1>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" onClick={() => setTab("schedule")} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FFD45C] text-[#29243A] text-sm font-extrabold cursor-pointer">
                <Plus size={16} weight="bold" /> Quick-create class
              </button>
              <Link href="/classroom/room_studio_live_01" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-bold">
                <VideoCamera size={16} /> Open Studio
              </Link>
            </div>
          </div>
        </section>

        {toast && <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] px-4 py-3 text-sm font-semibold text-[#0E6E63] animate-pop-in">{toast}</div>}

        <nav className="flex gap-1.5 overflow-x-auto pb-1">
          {([
            { id: "overview", label: "Overview", icon: ChalkboardTeacher },
            { id: "schedule", label: "Schedule & Create", icon: CalendarBlank },
            { id: "students", label: `Students (${submissions.length})`, icon: Users },
            { id: "earnings", label: "Earnings & Payouts", icon: CurrencyDollar },
            { id: "profile", label: "Artist Profile", icon: Notebook },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition ${tab === t.id ? "bg-[#7954E8] text-white shadow-sm" : "bg-white border border-[#EDE3D5] text-[#584F6E] hover:border-[#7954E8]"}`}>
                <Icon size={15} weight={tab === t.id ? "fill" : "duotone"} /> {t.label}
              </button>
            );
          })}
        </nav>

        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <JoyStatCard label="Active students" value={students.length} icon={<Users size={18} weight="fill" />} tone="purple" />
              <JoyStatCard label="Group workshops" value={groupClasses.length} icon={<CalendarBlank size={18} weight="fill" />} tone="coral" />
              <JoyStatCard label="Net earnings" value={formatMoney(earnings.totalNetCents, earnings.currency)} icon={<CurrencyDollar size={18} weight="fill" />} tone="turquoise" />
              <JoyStatCard label="Eligible payout" value={formatMoney(earnings.eligiblePayoutCents, earnings.currency)} icon={<CheckCircle size={18} weight="fill" />} tone="yellow" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
                <h2 className="font-display text-lg font-extrabold text-[#29243A]">Teaching schedule & rooms</h2>
                <div className="divide-y divide-[#F4ECE1]">
                  {bookings.map((b) => (
                    <div key={String(b.id)} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#29243A]">{String(b.title)}</div>
                        <div className="text-xs text-[#786F8C] font-mono mt-0.5 flex flex-wrap items-center gap-2">
                          <span>{String(b.student_name)}</span>
                          <span>· {formatDateTimeInTz(String(b.scheduled_start_utc), timezone)}</span>
                          <StatusPill status={String(b.status)} />
                        </div>
                      </div>
                      <Link href={`/classroom/${String(b.join_room_id)}`} className="px-4 py-2 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-xs font-bold w-fit">Host room</Link>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
                <h2 className="font-display text-lg font-extrabold text-[#29243A]">Practice journals queue</h2>
                {summaries.length === 0 ? (
                  <p className="text-xs text-[#786F8C]">End a live class to generate an evidence-based journal.</p>
                ) : (
                  <div className="space-y-2.5">
                    {summaries.map((s) => (
                      <Link key={String(s.id)} href={`/classroom/${String(s.room_id)}/report`} className="block rounded-2xl border border-[#EDE3D5] p-3.5 hover:border-[#7954E8] transition">
                        <div className="flex justify-between items-center"><ColorBadge variant="coral" className="uppercase">{String(s.instrument)}</ColorBadge><StatusPill status={String(s.status)} /></div>
                        <div className="text-sm font-bold text-[#29243A] mt-2">{s.student_name ? String(s.student_name) : "Group session"}</div>
                        <div className="text-[11px] font-mono text-[#786F8C] mt-1">Chords: {((s.chords_covered as string[]) || []).join(", ") || "None"}</div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "schedule" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={createClass} className="lg:col-span-6 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <h2 className="font-display font-extrabold text-[#29243A] flex items-center gap-1.5"><Plus size={18} className="text-[#7954E8]" /> Create private or group class</h2>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2EDFF] rounded-full">
                <button type="button" onClick={() => setClassMode("group")} className={`py-2 rounded-full text-xs font-bold cursor-pointer ${classMode === "group" ? "bg-[#7954E8] text-white" : "text-[#5030AD]"}`}>Group workshop</button>
                <button type="button" onClick={() => setClassMode("private")} className={`py-2 rounded-full text-xs font-bold cursor-pointer ${classMode === "private" ? "bg-[#7954E8] text-white" : "text-[#5030AD]"}`}>Private 1:1</button>
              </div>
              <input required value={classTitle} onChange={(e) => setClassTitle(e.target.value)} placeholder="e.g., Barre Chords & Rhythm Clinic" className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={classInstrument} onChange={(e) => setClassInstrument(e.target.value)} className="rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white">{INSTRUMENT_CATALOG.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
                <input type="datetime-local" value={classStart} onChange={(e) => setClassStart(e.target.value)} className="rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm font-mono" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Price (USD)</label><input type="number" min={0} value={classPrice} onChange={(e) => setClassPrice(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
                {classMode === "group" ? (
                  <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Max students</label><input type="number" min={2} max={25} value={classMax} onChange={(e) => setClassMax(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
                ) : (
                  <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Student</label><select value={classStudentId} onChange={(e) => setClassStudentId(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm bg-white">{students.map((st) => <option key={String(st.id)} value={String(st.id)}>{String(st.full_name)}</option>)}</select></div>
                )}
              </div>
              <button type="submit" className="w-full py-3 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-sm font-extrabold cursor-pointer">
                {classMode === "group" ? "Publish group workshop" : "Schedule private class"}
              </button>
            </form>

            <div className="lg:col-span-6 space-y-6">
              <form onSubmit={addAvailability} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
                <h2 className="font-display font-extrabold text-[#29243A]">Weekly availability</h2>
                <div className="grid grid-cols-3 gap-2">
                  <select value={avlDay} onChange={(e) => setAvlDay(Number(e.target.value))} className="rounded-xl border border-[#EDE3D5] px-2 py-2 text-sm bg-white">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
                  <input type="time" value={avlStart} onChange={(e) => setAvlStart(e.target.value)} className="rounded-xl border border-[#EDE3D5] px-2 py-2 text-sm font-mono" />
                  <input type="time" value={avlEnd} onChange={(e) => setAvlEnd(e.target.value)} className="rounded-xl border border-[#EDE3D5] px-2 py-2 text-sm font-mono" />
                </div>
                <button type="submit" className="px-5 py-2 rounded-full bg-[#29243A] text-white text-xs font-bold cursor-pointer">Add window</button>
                <div className="flex flex-wrap gap-1.5 pt-1">{availability.map((a) => <ColorBadge key={String(a.id)} variant="sky" className="font-mono">{DAYS[Number(a.day_of_week)]} {String(a.start_time_local)}–{String(a.end_time_local)}</ColorBadge>)}</div>
              </form>
              <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <h2 className="font-display font-extrabold text-[#29243A]">Group workshops ({groupClasses.length})</h2>
                {groupClasses.map((gc) => (
                  <div key={String(gc.id)} className="flex items-center justify-between text-sm py-2 border-b border-[#F4ECE1] last:border-0">
                    <div><div className="font-bold text-[#29243A]">{String(gc.title)}</div><div className="text-xs font-mono text-[#786F8C]">{String(gc.enrolled_count)}/{String(gc.max_students)} seats</div></div>
                    <Link href={`/classroom/${String(gc.room_id)}`} className="px-3.5 py-1.5 rounded-full bg-[#29243A] text-white text-xs font-bold">Open</Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "students" && (
          <div className="space-y-6">
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <h2 className="font-display font-extrabold text-[#29243A]">Practice submissions to review</h2>
              {submissions.length === 0 ? <p className="text-sm text-[#786F8C]">No practice recordings submitted yet.</p> : submissions.map((sub) => (
                <div key={String(sub.id)} className="rounded-2xl border border-[#EDE3D5] p-4 space-y-2.5">
                  <div className="flex justify-between text-sm"><span className="font-bold text-[#29243A]">{String(sub.student_name)} — {String(sub.homework_title)}</span><span className="text-xs font-mono text-[#786F8C]">{String(sub.duration_mins)}m</span></div>
                  <p className="text-xs text-[#584F6E]">{String(sub.notes)}</p>
                  {sub.media_storage_key ? <a href={`/api/uploads/${String(sub.media_storage_key)}`} target="_blank" rel="noreferrer" className="inline-block text-xs font-bold text-[#7954E8] underline">Listen / download clip</a> : null}
                  {sub.teacher_feedback ? <div className="text-xs text-[#0E6E63] bg-[#E6FBF8] rounded-xl p-2.5">Reviewed ({String(sub.score)}/5): {String(sub.teacher_feedback)}</div> : (
                    <div className="flex gap-2">
                      <input value={feedbackMap[String(sub.id)] || ""} onChange={(e) => setFeedbackMap((m) => ({ ...m, [String(sub.id)]: e.target.value }))} placeholder="Write encouraging feedback…" className="flex-1 rounded-xl border border-[#EDE3D5] px-3 py-1.5 text-xs" />
                      <button type="button" onClick={() => gradeSubmission(String(sub.id))} className="px-4 py-1.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-xs font-extrabold cursor-pointer">Score 5/5</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h2 className="font-display font-extrabold text-[#29243A]">Attendance log ({attendance.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {attendance.map((a) => (
                  <div key={String(a.id)} className="rounded-2xl bg-[#FFF9F1] border border-[#EDE3D5] p-3">
                    <div className="font-bold text-[#29243A]">{String(a.student_name)}</div>
                    <div className="font-mono text-[#786F8C]">{String(a.room_id)} · {String(a.status)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "earnings" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <JoyStatCard label="Gross lessons" value={formatMoney(earnings.totalGrossCents, earnings.currency)} icon={<CurrencyDollar size={18} />} tone="purple" />
              <JoyStatCard label="Platform commission" value={`-${formatMoney(earnings.totalCommissionCents, earnings.currency)}`} icon={<CurrencyDollar size={18} />} tone="coral" />
              <JoyStatCard label="Teacher net" value={formatMoney(earnings.totalNetCents, earnings.currency)} icon={<CheckCircle size={18} />} tone="turquoise" />
              <JoyStatCard label="Paid out" value={formatMoney(earnings.paidOutCents || 0, earnings.currency)} icon={<CheckCircle size={18} />} tone="yellow" />
            </div>
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 overflow-x-auto">
              <h2 className="font-display font-extrabold text-[#29243A] mb-3">Commission ledger</h2>
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#EDE3D5] text-xs uppercase text-[#786F8C]"><tr><th className="py-2 pr-4">Date</th><th className="py-2 pr-4">Purpose</th><th className="py-2 pr-4">Gross</th><th className="py-2 pr-4">Fee %</th><th className="py-2">Net</th></tr></thead>
                <tbody className="divide-y divide-[#F4ECE1]">
                  {earnings.commissions.map((c) => (
                    <tr key={String(c.id)}>
                      <td className="py-2.5 pr-4 text-xs font-mono">{new Date(String(c.created_at)).toLocaleDateString()}</td>
                      <td className="py-2.5 pr-4 capitalize">{String(c.purpose).replace(/_/g, " ")}</td>
                      <td className="py-2.5 pr-4 font-mono">{formatMoney(Number(c.gross_cents), String(c.currency))}</td>
                      <td className="py-2.5 pr-4 font-mono text-[#786F8C]">{String(c.commission_pct)}%</td>
                      <td className="py-2.5 font-mono font-extrabold text-[#0F9D8C]">{formatMoney(Number(c.teacher_net_cents), String(c.currency))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6">
              <h2 className="font-display font-extrabold text-[#29243A] mb-3">Payout history</h2>
              {earnings.payouts.map((po) => (
                <div key={String(po.id)} className="flex items-center justify-between py-3 border-b border-[#F4ECE1] last:border-0 text-sm">
                  <div>
                    <div className="font-mono font-extrabold text-[#29243A]">{formatMoney(Number(po.amount_cents), String(po.currency))}</div>
                    <div className="text-xs text-[#786F8C] font-mono">{String(po.period_start)} → {String(po.period_end)} {po.transfer_ref ? `· ${String(po.transfer_ref)}` : ""}</div>
                  </div>
                  <StatusPill status={String(po.status)} />
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "profile" && (
          <form onSubmit={saveProfile} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 max-w-2xl space-y-4">
            <h2 className="font-display font-extrabold text-[#29243A]">Artist profile & lesson pricing</h2>
            <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Headline</label><input value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm" /></div>
            <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Bio</label><textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm" /></div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Hourly ({earnings.currency})</label><input type="number" value={hourlyMajor} onChange={(e) => setHourlyMajor(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
              <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Demo ({earnings.currency})</label><input type="number" value={demoMajor} onChange={(e) => setDemoMajor(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
              <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Max group</label><input type="number" min={2} max={25} value={maxGroup} onChange={(e) => setMaxGroup(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
            </div>
            <button type="submit" className="px-6 py-3 rounded-full bg-[#7954E8] text-white text-sm font-bold cursor-pointer">Save artist profile</button>
          </form>
        )}
      </main>
    </div>
  );
}
