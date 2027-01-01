"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarBlank,
  CheckCircle,
  CurrencyDollar,
  Plus,
  Star,
  Trash,
  UploadSimple,
  Users,
  VideoCamera,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/dashboards/DashboardShell";
import { MessagesPanel } from "@/components/dashboards/MessagesPanel";
import {
  ColorBadge,
  FloatingMusicNotes,
  JoyStatCard,
  MusicianAvatar,
  PageSkeleton,
  StatusPill,
} from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { INSTRUMENT_CATALOG } from "@/lib/config/brand";
import { TEACHER_NAV } from "@/lib/config/navigation";
import { formatDateTimeInTz, formatMoney } from "@/lib/utils";

type TeacherTab =
  | "overview"
  | "classes"
  | "students"
  | "schedule"
  | "create"
  | "materials"
  | "earnings"
  | "messages"
  | "profile";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function TeacherDashboardClient({ initialTab = "overview" }: { initialTab?: string }) {
  const { user, loadingAuth, timezone } = useApp();
  const [tab, setTab] = useState<TeacherTab>(
    (["overview", "classes", "students", "schedule", "create", "materials", "earnings", "messages", "profile"].includes(initialTab)
      ? initialTab
      : "overview") as TeacherTab
  );
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Create class state
  const [classMode, setClassMode] = useState<"group" | "private">("group");
  const [classTitle, setClassTitle] = useState("");
  const [classDesc, setClassDesc] = useState("");
  const [classInstrument, setClassInstrument] = useState("guitar");
  const [classStart, setClassStart] = useState(() => new Date(Date.now() + 2 * 24 * 3600_000).toISOString().slice(0, 16));
  const [classDuration, setClassDuration] = useState(60);
  const [classMax, setClassMax] = useState(10);
  const [classPrice, setClassPrice] = useState(25);
  const [classStudentId, setClassStudentId] = useState("");

  // Availability state
  const [avlDay, setAvlDay] = useState(1);
  const [avlStart, setAvlStart] = useState("09:00");
  const [avlEnd, setAvlEnd] = useState("18:00");

  // Material upload state
  const [matTitle, setMatTitle] = useState("");
  const [matType, setMatType] = useState<"pdf" | "sheet_music" | "audio" | "exercise" | "link">("exercise");
  const [matUrl, setMatUrl] = useState("");

  // Homework assignment state
  const [hwStudentId, setHwStudentId] = useState("");
  const [hwTitle, setHwTitle] = useState("");
  const [hwInstructions, setHwInstructions] = useState("");
  const [hwBpm, setHwBpm] = useState(72);
  const [hwChords, setHwChords] = useState("G, C, D");

  // Profile editor state
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [hourlyMajor, setHourlyMajor] = useState(25);
  const [demoMajor, setDemoMajor] = useState(5);
  const [maxGroup, setMaxGroup] = useState(10);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [scoreMap, setScoreMap] = useState<Record<string, number>>({});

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
          setHourlyMajor(Math.round((d.profile.hourly_rate_cents || 2500) / 100));
          setDemoMajor(Math.round((d.profile.demo_price_cents || 500) / 100));
          setMaxGroup(d.profile.max_group_size || 10);
        }
        if (d.students?.[0]) {
          setClassStudentId((prev) => prev || d.students[0].id);
          setHwStudentId((prev) => prev || d.students[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!loadingAuth && user) load();
  }, [loadingAuth, user, load]);

  const notify = (m: string) => {
    setToast(m);
    setErrorMsg("");
    setTimeout(() => setToast(""), 3500);
  };
  const fail = (m: string) => {
    setErrorMsg(m);
    setTimeout(() => setErrorMsg(""), 4000);
  };

  const createClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/teacher/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: classMode,
        title: classTitle,
        description: classDesc,
        instrument: classInstrument,
        scheduledStartUtc: new Date(classStart).toISOString(),
        durationMins: classDuration,
        maxStudents: classMax,
        priceUsd: classPrice,
        currency: "USD",
        studentId: classMode === "private" ? classStudentId : undefined,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(classMode === "group" ? "Group workshop published!" : "Private lesson scheduled!");
      setClassTitle("");
      setClassDesc("");
      load();
      setTab("classes");
    } else fail(d.error || "Could not create class");
  };

  const cancelBooking = async (bookingId: string) => {
    if (!confirm("Cancel this scheduled lesson?")) return;
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", reason: "Cancelled by teacher" }),
    });
    if (res.ok) {
      notify("Lesson cancelled and student notified.");
      load();
    } else fail("Could not cancel lesson");
  };

  const addAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/teacher/availability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dayOfWeek: avlDay, startTimeLocal: avlStart, endTimeLocal: avlEnd }),
    });
    if (res.ok) {
      notify("Availability window added.");
      load();
    } else fail("Invalid availability window");
  };

  const removeAvailability = async (id: string) => {
    const res = await fetch(`/api/teacher/availability?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      notify("Availability window removed.");
      load();
    }
  };

  const addLinkMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matTitle.trim()) return;
    const res = await fetch("/api/teacher/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: matTitle.trim(),
        materialType: matType,
        externalUrl: matUrl.trim() || undefined,
      }),
    });
    if (res.ok) {
      notify("Teaching material added!");
      setMatTitle("");
      setMatUrl("");
      load();
    } else fail("Could not add material");
  };

  const uploadMaterialFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("purpose", "material");
    const upRes = await fetch("/api/uploads", { method: "POST", body: fd });
    const up = await upRes.json();
    if (!upRes.ok || !up.file?.id) {
      fail(up.error || "File upload failed");
      return;
    }
    const res = await fetch("/api/teacher/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: matTitle.trim() || file.name,
        materialType: file.name.toLowerCase().endsWith(".pdf") ? "pdf" : "sheet_music",
        storageKey: up.file.id,
        originalFilename: file.name,
      }),
    });
    if (res.ok) {
      notify(`Uploaded "${file.name}" to your library!`);
      setMatTitle("");
      load();
    }
  };

  const deleteMaterial = async (id: string) => {
    const res = await fetch(`/api/teacher/materials/${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("Material removed.");
      load();
    }
  };

  const assignHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwStudentId || !hwTitle.trim()) return;
    const res = await fetch("/api/teacher/homework", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: hwStudentId,
        title: hwTitle.trim(),
        instructions: hwInstructions.trim(),
        targetBpm: hwBpm,
        targetChords: hwChords
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      notify("Homework assigned and student notified!");
      setHwTitle("");
      setHwInstructions("");
      load();
    } else fail(d.error || "Could not assign homework");
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/teacher/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        headline,
        bio,
        hourlyRateMajor: hourlyMajor,
        demoPriceMajor: demoMajor,
        maxGroupSize: maxGroup,
        teachingFormat: "both",
        timezone,
      }),
    });
    if (res.ok) {
      notify("Educator profile & pricing saved.");
      load();
    } else fail("Could not save profile");
  };

  const gradeSubmission = async (subId: string) => {
    const feedback = feedbackMap[subId] || "Solid consistency! Keep working with the metronome.";
    const score = scoreMap[subId] || 5;
    const res = await fetch(`/api/teacher/submissions/${subId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedback, score }),
    });
    if (res.ok) {
      notify("Feedback sent to student!");
      load();
    }
  };

  if (loadingAuth || loading) {
    return (
      <DashboardShell
        roleLabel="Teacher Studio"
        roleTone="teacher"
        navItems={TEACHER_NAV}
        activeTab={tab}
        onSelectTab={(t) => setTab(t as TeacherTab)}
      >
        <PageSkeleton />
      </DashboardShell>
    );
  }

  const bookings = (data?.bookings || []) as Record<string, unknown>[];
  const groupClasses = (data?.groupClasses || []) as Record<string, unknown>[];
  const availability = (data?.availability || []) as Record<string, unknown>[];
  const students = (data?.students || []) as Record<string, unknown>[];
  const summaries = (data?.summaries || []) as Record<string, unknown>[];
  const submissions = (data?.submissions || []) as Record<string, unknown>[];
  const attendance = (data?.attendance || []) as Record<string, unknown>[];
  const reviews = (data?.reviews || []) as Record<string, unknown>[];
  const materials = (data?.materials || []) as Record<string, unknown>[];
  const earnings = (data?.earnings || {
    currency: "USD",
    totalGrossCents: 0,
    totalCommissionCents: 0,
    totalNetCents: 0,
    paidOutCents: 0,
    eligiblePayoutCents: 0,
    commissions: [],
    payouts: [],
  }) as {
    currency: string;
    totalGrossCents: number;
    totalCommissionCents: number;
    totalNetCents: number;
    paidOutCents: number;
    eligiblePayoutCents: number;
    commissions: Record<string, unknown>[];
    payouts: Record<string, unknown>[];
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const todaysClasses = bookings.filter((b) =>
    String(b.scheduled_start_utc).startsWith(todayStr)
  );
  const upcomingBookings = bookings.filter((b) =>
    ["confirmed", "in_progress"].includes(String(b.status))
  );
  const nextRoomId = upcomingBookings[0]
    ? String(upcomingBookings[0].join_room_id)
    : groupClasses[0]
    ? String(groupClasses[0].room_id)
    : null;

  return (
    <DashboardShell
      roleLabel="Teacher Studio"
      roleTone="teacher"
      navItems={TEACHER_NAV}
      activeTab={tab}
      onSelectTab={(t) => setTab(t as TeacherTab)}
    >
      {/* Pro Digital Music Studio Banner — NO Find Teachers anywhere */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#1D1733] via-[#5030AD] to-[#29243A] p-6 sm:p-8 text-white shadow-music">
        <FloatingMusicNotes />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <MusicianAvatar name={user?.full_name || "Teacher"} size="lg" />
            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-[11px] font-extrabold uppercase">
                <CheckCircle size={13} weight="fill" /> Verified Educator Studio
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
                Welcome back, {user?.full_name}
              </h1>
              <p className="text-xs text-white/80 mt-0.5">
                {todaysClasses.length} lesson(s) today · {upcomingBookings.length} upcoming · Timezone: {timezone}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setTab("create")}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FFD45C] text-[#29243A] text-sm font-extrabold cursor-pointer"
            >
              <Plus size={16} weight="bold" /> Create Class
            </button>
            {nextRoomId && (
              <Link
                href={`/classroom/${nextRoomId}`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-sm font-extrabold"
              >
                <VideoCamera size={16} weight="fill" /> Host Next Class
              </Link>
            )}
          </div>
        </div>
      </section>

      {toast && <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] px-4 py-3 text-sm font-semibold text-[#0E6E63] animate-pop-in">{toast}</div>}
      {errorMsg && <div className="rounded-2xl bg-[#FFF0F2] border border-[#FFC8D0] px-4 py-3 text-sm font-semibold text-[#C82A46]">{errorMsg}</div>}

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <JoyStatCard label="Total students" value={students.length} icon={<Users size={18} weight="fill" />} tone="purple" />
            <JoyStatCard label="Upcoming classes" value={upcomingBookings.length} sublabel={`${groupClasses.length} group workshops`} icon={<CalendarBlank size={18} weight="fill" />} tone="coral" />
            <JoyStatCard label="Net earnings" value={formatMoney(earnings.totalNetCents, earnings.currency)} icon={<CurrencyDollar size={18} weight="fill" />} tone="turquoise" />
            <JoyStatCard label="Eligible payout" value={formatMoney(earnings.eligiblePayoutCents, earnings.currency)} icon={<CheckCircle size={18} weight="fill" />} tone="yellow" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-[#29243A]">Today&apos;s & upcoming schedule</h2>
                <button type="button" onClick={() => setTab("create")} className="text-xs font-bold text-[#7954E8] cursor-pointer hover:underline">+ New class</button>
              </div>
              {bookings.length === 0 && groupClasses.length === 0 ? (
                <div className="rounded-2xl bg-[#FFF9F1] border border-dashed border-[#DFD5FF] p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#584F6E]">No classes scheduled yet.</p>
                  <button type="button" onClick={() => setTab("create")} className="px-4 py-2 rounded-full bg-[#29243A] text-[#42D6C3] text-xs font-bold cursor-pointer">
                    Create a Group Workshop
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#F4ECE1]">
                  {bookings.slice(0, 6).map((b) => (
                    <div key={String(b.id)} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#29243A]">{String(b.title)}</div>
                        <div className="text-xs text-[#786F8C] font-mono mt-0.5 flex flex-wrap items-center gap-2">
                          <span>{String(b.student_name)}</span>
                          <span>· {formatDateTimeInTz(String(b.scheduled_start_utc), timezone)}</span>
                          <StatusPill status={String(b.status)} />
                        </div>
                      </div>
                      <Link href={`/classroom/${String(b.join_room_id)}`} className="px-4 py-2 rounded-full bg-[#29243A] hover:bg-[#5030AD] text-white text-xs font-bold w-fit">
                        Host room
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <h2 className="font-display text-lg font-extrabold text-[#29243A]">Lesson summaries queue</h2>
                {summaries.length === 0 ? (
                  <p className="text-xs text-[#786F8C]">End a live class to generate an evidence-based summary for your review.</p>
                ) : (
                  <div className="space-y-2.5">
                    {summaries.slice(0, 4).map((s) => (
                      <Link key={String(s.id)} href={`/classroom/${String(s.room_id)}/report`} className="block rounded-2xl border border-[#EDE3D5] p-3.5 hover:border-[#7954E8] transition">
                        <div className="flex justify-between items-center"><ColorBadge variant="coral" className="uppercase">{String(s.instrument)}</ColorBadge><StatusPill status={String(s.status)} /></div>
                        <div className="text-sm font-bold text-[#29243A] mt-2">{s.student_name ? String(s.student_name) : "Group session"}</div>
                        <div className="text-[11px] font-mono text-[#786F8C] mt-1">Chords: {((s.chords_covered as string[]) || []).join(", ") || "None logged"}</div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <h2 className="font-display text-lg font-extrabold text-[#29243A]">Recent reviews ({reviews.length})</h2>
                {reviews.length === 0 ? (
                  <p className="text-xs text-[#786F8C]">Student reviews appear here after completed classes.</p>
                ) : (
                  reviews.slice(0, 3).map((r) => (
                    <div key={String(r.id)} className="border-b border-[#F4ECE1] pb-2.5 last:border-0 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold">
                        <span>{String(r.student_name)}</span>
                        <span className="text-[#F59E0B] inline-flex items-center gap-0.5"><Star size={12} weight="fill" /> {String(r.rating)}/5</span>
                      </div>
                      <p className="text-[#584F6E]">{String(r.comment)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MY CLASSES (Private + Group management) */}
      {tab === "classes" && (
        <div className="space-y-6">
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4 overflow-x-auto">
            <h2 className="font-display text-lg font-extrabold text-[#29243A]">Private bookings & history ({bookings.length})</h2>
            {bookings.length === 0 ? (
              <p className="text-sm text-[#786F8C]">No bookings yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#EDE3D5] text-xs uppercase text-[#786F8C]">
                  <tr><th className="py-2.5 pr-4">Lesson</th><th className="py-2.5 pr-4">Student</th><th className="py-2.5 pr-4">Time</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 text-right">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-[#F4ECE1]">
                  {bookings.map((b) => (
                    <tr key={String(b.id)}>
                      <td className="py-3 pr-4">
                        <div className="font-bold text-[#29243A]">{String(b.title)}</div>
                        <div className="text-[11px] font-mono text-[#786F8C] uppercase">{String(b.mode)} · {b.is_free_demo ? "Free Demo" : formatMoney(Number(b.price_cents), String(b.currency))}</div>
                      </td>
                      <td className="py-3 pr-4">{String(b.student_name)}</td>
                      <td className="py-3 pr-4 text-xs font-mono">{formatDateTimeInTz(String(b.scheduled_start_utc), timezone)}</td>
                      <td className="py-3 pr-4"><StatusPill status={String(b.status)} /></td>
                      <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                        <Link href={`/classroom/${String(b.join_room_id)}`} className="px-3 py-1.5 rounded-full bg-[#29243A] text-white text-xs font-bold">Host</Link>
                        {["confirmed", "pending_payment"].includes(String(b.status)) && (
                          <button type="button" onClick={() => cancelBooking(String(b.id))} className="px-3 py-1.5 rounded-full border border-[#FFC8D0] text-[#C82A46] text-xs font-bold cursor-pointer">Cancel</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
            <h2 className="font-display text-lg font-extrabold text-[#29243A]">Group workshops ({groupClasses.length})</h2>
            {groupClasses.length === 0 ? (
              <p className="text-sm text-[#786F8C]">No group classes published yet. Use Create Class to launch one.</p>
            ) : (
              groupClasses.map((gc) => (
                <div key={String(gc.id)} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 border-b border-[#F4ECE1] last:border-0 text-sm">
                  <div>
                    <div className="font-bold text-[#29243A]">{String(gc.title)}</div>
                    <div className="text-xs font-mono text-[#786F8C]">
                      {String(gc.enrolled_count)}/{String(gc.max_students)} seats · {formatMoney(Number(gc.price_cents), String(gc.currency))} · {formatDateTimeInTz(String(gc.scheduled_start_utc), timezone)}
                    </div>
                  </div>
                  <Link href={`/classroom/${String(gc.room_id)}`} className="px-4 py-2 rounded-full bg-[#7954E8] text-white text-xs font-bold w-fit">
                    Open Studio
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* CREATE CLASS */}
      {tab === "create" && (
        <form onSubmit={createClass} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 max-w-2xl space-y-4">
          <h2 className="font-display text-xl font-extrabold text-[#29243A] flex items-center gap-2">
            <Plus size={20} className="text-[#7954E8]" /> Create private or group class
          </h2>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2EDFF] rounded-full">
            <button type="button" onClick={() => setClassMode("group")} className={`py-2 rounded-full text-xs font-bold cursor-pointer ${classMode === "group" ? "bg-[#29243A] text-[#42D6C3]" : "text-[#5030AD]"}`}>Group workshop</button>
            <button type="button" onClick={() => setClassMode("private")} className={`py-2 rounded-full text-xs font-bold cursor-pointer ${classMode === "private" ? "bg-[#29243A] text-[#42D6C3]" : "text-[#5030AD]"}`}>Private 1:1</button>
          </div>
          <input required value={classTitle} onChange={(e) => setClassTitle(e.target.value)} placeholder="e.g., Barre Chords & Rhythm Clinic" className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm" />
          <textarea rows={2} value={classDesc} onChange={(e) => setClassDesc(e.target.value)} placeholder="What will students learn?" className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={classInstrument} onChange={(e) => setClassInstrument(e.target.value)} className="rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white">{INSTRUMENT_CATALOG.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
            <input type="datetime-local" value={classStart} onChange={(e) => setClassStart(e.target.value)} className="rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm font-mono sm:col-span-2" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Price (USD)</label><input type="number" min={0} value={classPrice} onChange={(e) => setClassPrice(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
            <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Duration (min)</label><input type="number" min={15} max={180} value={classDuration} onChange={(e) => setClassDuration(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
            {classMode === "group" ? (
              <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Max students</label><input type="number" min={2} max={25} value={classMax} onChange={(e) => setClassMax(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#584F6E]">Student</label>
                <select value={classStudentId} onChange={(e) => setClassStudentId(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm bg-white">
                  {students.length === 0 ? <option value="">No booked students yet</option> : students.map((st) => <option key={String(st.id)} value={String(st.id)}>{String(st.full_name)}</option>)}
                </select>
              </div>
            )}
          </div>
          <button type="submit" className="w-full py-3 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-sm font-extrabold cursor-pointer">
            {classMode === "group" ? "Publish group workshop" : "Schedule private class"}
          </button>
        </form>
      )}

      {/* SCHEDULE / AVAILABILITY */}
      {tab === "schedule" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={addAvailability} className="lg:col-span-5 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
            <h2 className="font-display font-extrabold text-[#29243A]">Add weekly availability</h2>
            <div className="grid grid-cols-3 gap-2">
              <select value={avlDay} onChange={(e) => setAvlDay(Number(e.target.value))} className="rounded-xl border border-[#EDE3D5] px-2 py-2 text-sm bg-white">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
              <input type="time" value={avlStart} onChange={(e) => setAvlStart(e.target.value)} className="rounded-xl border border-[#EDE3D5] px-2 py-2 text-sm font-mono" />
              <input type="time" value={avlEnd} onChange={(e) => setAvlEnd(e.target.value)} className="rounded-xl border border-[#EDE3D5] px-2 py-2 text-sm font-mono" />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-full bg-[#29243A] text-[#42D6C3] text-xs font-extrabold cursor-pointer">Add slot window</button>
          </form>
          <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
            <h2 className="font-display font-extrabold text-[#29243A]">Current availability ({availability.length})</h2>
            <div className="flex flex-wrap gap-2">
              {availability.map((a) => (
                <div key={String(a.id)} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EBF6FF] border border-[#BCE0FD] text-xs font-mono text-[#175B96]">
                  <span>{DAYS[Number(a.day_of_week)]} {String(a.start_time_local)}–{String(a.end_time_local)}</span>
                  <button type="button" onClick={() => removeAvailability(String(a.id))} className="text-[#C82A46] hover:scale-110 cursor-pointer" aria-label="Remove window">
                    <Trash size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MY STUDENTS + HOMEWORK ASSIGNMENT + SUBMISSIONS */}
      {tab === "students" && (
        <div className="space-y-6">
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
            <h2 className="font-display font-extrabold text-[#29243A]">My Students ({students.length})</h2>
            {students.length === 0 ? (
              <p className="text-sm text-[#786F8C]">Students appear here once they book a lesson with you.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {students.map((st) => (
                  <div key={String(st.id)} className="rounded-2xl bg-[#FFF9F1] border border-[#EDE3D5] p-4 flex items-center gap-3">
                    <MusicianAvatar name={String(st.full_name)} size="sm" />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#29243A] truncate">{String(st.full_name)}</div>
                      <div className="text-[11px] font-mono text-[#786F8C]">{String(st.skill_level || "beginner")} · {String(st.lessons_count)} lesson(s)</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {students.length > 0 && (
            <form onSubmit={assignHomework} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h2 className="font-display font-extrabold text-[#29243A]">Assign homework</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={hwStudentId} onChange={(e) => setHwStudentId(e.target.value)} className="rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm bg-white">{students.map((st) => <option key={String(st.id)} value={String(st.id)}>{String(st.full_name)}</option>)}</select>
                <input required value={hwTitle} onChange={(e) => setHwTitle(e.target.value)} placeholder="Assignment title" className="rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm sm:col-span-2" />
              </div>
              <textarea required rows={2} value={hwInstructions} onChange={(e) => setHwInstructions(e.target.value)} placeholder="Practice instructions…" className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input value={hwChords} onChange={(e) => setHwChords(e.target.value)} placeholder="Chords: G, C, D" className="rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" />
                <input type="number" min={30} max={240} value={hwBpm} onChange={(e) => setHwBpm(Number(e.target.value))} placeholder="BPM" className="rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" />
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">Assign homework</button>
            </form>
          )}

          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
            <h2 className="font-display font-extrabold text-[#29243A]">Practice submissions ({submissions.length})</h2>
            {submissions.length === 0 ? <p className="text-sm text-[#786F8C]">No practice recordings submitted yet.</p> : submissions.map((sub) => (
              <div key={String(sub.id)} className="rounded-2xl border border-[#EDE3D5] p-4 space-y-2.5">
                <div className="flex justify-between text-sm"><span className="font-bold text-[#29243A]">{String(sub.student_name)} — {String(sub.homework_title)}</span><span className="text-xs font-mono text-[#786F8C]">{String(sub.duration_mins)}m</span></div>
                <p className="text-xs text-[#584F6E]">{String(sub.notes)}</p>
                {sub.media_storage_key ? <a href={`/api/uploads/${String(sub.media_storage_key)}`} target="_blank" rel="noreferrer" className="inline-block text-xs font-bold text-[#7954E8] underline">Listen / download clip</a> : null}
                {sub.teacher_feedback ? <div className="text-xs text-[#0E6E63] bg-[#E6FBF8] rounded-xl p-2.5">Reviewed ({String(sub.score)}/5): {String(sub.teacher_feedback)}</div> : (
                  <div className="flex flex-wrap gap-2">
                    <input value={feedbackMap[String(sub.id)] || ""} onChange={(e) => setFeedbackMap((m) => ({ ...m, [String(sub.id)]: e.target.value }))} placeholder="Write encouraging feedback…" className="flex-1 min-w-[180px] rounded-xl border border-[#EDE3D5] px-3 py-1.5 text-xs" />
                    <select value={scoreMap[String(sub.id)] || 5} onChange={(e) => setScoreMap((m) => ({ ...m, [String(sub.id)]: Number(e.target.value) }))} className="rounded-xl border border-[#EDE3D5] px-2 py-1.5 text-xs bg-white">
                      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}/5</option>)}
                    </select>
                    <button type="button" onClick={() => gradeSubmission(String(sub.id))} className="px-4 py-1.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-xs font-extrabold cursor-pointer">Send feedback</button>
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

      {/* TEACHING MATERIALS */}
      {tab === "materials" && (
        <div className="space-y-6">
          <form onSubmit={addLinkMaterial} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
            <h2 className="font-display font-extrabold text-[#29243A]">Upload or link teaching material</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder="Title (e.g., G Major Chord Chart)" className="rounded-2xl border border-[#EDE3D5] px-3.5 py-2 text-sm sm:col-span-2" />
              <select value={matType} onChange={(e) => setMatType(e.target.value as typeof matType)} className="rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm bg-white">
                <option value="exercise">Exercise</option>
                <option value="sheet_music">Sheet music</option>
                <option value="pdf">PDF</option>
                <option value="audio">Audio</option>
                <option value="link">Link</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <input value={matUrl} onChange={(e) => setMatUrl(e.target.value)} placeholder="External URL (optional)" className="flex-1 min-w-[200px] rounded-2xl border border-[#EDE3D5] px-3.5 py-2 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">Save link</button>
              <label className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#29243A] text-[#42D6C3] text-xs font-bold cursor-pointer">
                <UploadSimple size={15} /> Upload file
                <input type="file" accept=".pdf,.png,.jpg,.mp3,.wav,.musicxml,.mid" onChange={uploadMaterialFile} className="hidden" />
              </label>
            </div>
          </form>

          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
            <h2 className="font-display font-extrabold text-[#29243A]">Library ({materials.length})</h2>
            {materials.length === 0 ? <p className="text-sm text-[#786F8C]">No teaching materials uploaded yet.</p> : materials.map((m) => (
              <div key={String(m.id)} className="flex items-center justify-between py-2.5 border-b border-[#F4ECE1] last:border-0 text-sm">
                <div>
                  <div className="font-bold text-[#29243A]">{String(m.title)}</div>
                  <div className="text-xs font-mono text-[#786F8C] uppercase">{String(m.material_type)}</div>
                </div>
                <div className="flex items-center gap-2">
                  {m.storage_key ? <a href={`/api/uploads/${String(m.storage_key)}`} className="text-xs font-bold text-[#7954E8]">Download</a> : m.external_url ? <a href={String(m.external_url)} target="_blank" rel="noreferrer" className="text-xs font-bold text-[#7954E8]">Open</a> : null}
                  <button type="button" onClick={() => deleteMaterial(String(m.id))} className="text-[#C82A46] p-1 cursor-pointer" aria-label="Delete material"><Trash size={15} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EARNINGS */}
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
            {earnings.commissions.length === 0 ? <p className="text-sm text-[#786F8C]">Earnings populate strictly from verified payment records.</p> : (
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
            )}
          </div>
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6">
            <h2 className="font-display font-extrabold text-[#29243A] mb-3">Payout history</h2>
            {earnings.payouts.length === 0 ? <p className="text-sm text-[#786F8C]">No payouts released yet.</p> : earnings.payouts.map((po) => (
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

      {/* MESSAGES */}
      {tab === "messages" && <MessagesPanel />}

      {/* PROFILE */}
      {tab === "profile" && (
        <form onSubmit={saveProfile} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 max-w-2xl space-y-4">
          <h2 className="font-display font-extrabold text-[#29243A]">Educator profile & pricing</h2>
          <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Headline</label><input value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm" /></div>
          <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Bio</label><textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm" /></div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Hourly ({earnings.currency})</label><input type="number" min={1} value={hourlyMajor} onChange={(e) => setHourlyMajor(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
            <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Demo ({earnings.currency})</label><input type="number" min={0} value={demoMajor} onChange={(e) => setDemoMajor(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
            <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Max group</label><input type="number" min={2} max={25} value={maxGroup} onChange={(e) => setMaxGroup(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
          </div>
          <button type="submit" className="px-6 py-3 rounded-full bg-[#7954E8] text-white text-sm font-bold cursor-pointer">Save educator profile</button>
        </form>
      )}
    </DashboardShell>
  );
}
