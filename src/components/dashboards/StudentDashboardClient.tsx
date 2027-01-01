"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BookOpen,
  CalendarBlank,
  ChartBar,
  CheckCircle,
  Clock,
  CreditCard,
  DownloadSimple,
  Fire,
  Guitar,
  Metronome,
  Microphone,
  MusicNotes,
  Notebook,
  PianoKeys,
  Star,
  Trash,
  Trophy,
  UploadSimple,
  VideoCamera,
  Waveform,
} from "@phosphor-icons/react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { DashboardShell } from "@/components/dashboards/DashboardShell";
import { MessagesPanel } from "@/components/dashboards/MessagesPanel";
import {
  AudioWaveform,
  ColorBadge,
  ConfettiBurst,
  FloatingMusicNotes,
  JoyStatCard,
  MusicianAvatar,
  PageSkeleton,
  StatusPill,
} from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { STUDENT_NAV } from "@/lib/config/navigation";
import { formatDateTimeInTz, formatMoney } from "@/lib/utils";

type StudentTab =
  | "overview"
  | "bookings"
  | "progress"
  | "homework"
  | "summaries"
  | "messages"
  | "billing"
  | "settings";

interface RecommendedTeacher {
  user_id: string;
  slug: string;
  full_name: string;
  headline: string;
  instruments: string[];
  hourly_rate_cents: number;
  demo_price_cents: number;
  currency: string;
  avg_rating: number;
}

const INSTRUMENT_TILES = [
  { id: "guitar", label: "Guitar", icon: Guitar, cls: "bg-[#FFF0F2] border-[#FFC8D0] text-[#C82A46]" },
  { id: "piano", label: "Piano", icon: PianoKeys, cls: "bg-[#F2EDFF] border-[#DFD5FF] text-[#5030AD]" },
  { id: "vocals", label: "Vocals", icon: Microphone, cls: "bg-[#E6FBF8] border-[#A7ECE3] text-[#0E6E63]" },
  { id: "violin", label: "Violin", icon: MusicNotes, cls: "bg-[#FFF7DA] border-[#FFE08A] text-[#805B00]" },
  { id: "drums", label: "Drums", icon: Metronome, cls: "bg-[#EBF6FF] border-[#BCE0FD] text-[#175B96]" },
  { id: "ukulele", label: "Ukulele", icon: Waveform, cls: "bg-[#F2EDFF] border-[#DFD5FF] text-[#5030AD]" },
];

export function StudentDashboardClient({ initialTab = "overview" }: { initialTab?: string }) {
  const { user, loadingAuth, timezone, displayPrice, refreshAuth } = useApp();
  const [tab, setTab] = useState<StudentTab>(
    (["overview", "bookings", "progress", "homework", "summaries", "messages", "billing", "settings"].includes(initialTab)
      ? initialTab
      : "overview") as StudentTab
  );
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [recommended, setRecommended] = useState<RecommendedTeacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [confetti, setConfetti] = useState(false);

  const [activeHwId, setActiveHwId] = useState<string | null>(null);
  const [subNotes, setSubNotes] = useState("");
  const [subMins, setSubMins] = useState(20);
  const [subFile, setSubFile] = useState<{ id: string; originalName: string; mimeType: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [rescheduleBooking, setRescheduleBooking] = useState<Record<string, unknown> | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState("");

  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reportText, setReportText] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/student/dashboard", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
        const prefInst = d.profile?.preferred_instruments?.[0] || "";
        fetch(`/api/teachers${prefInst ? `?instrument=${encodeURIComponent(prefInst)}` : ""}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((td) => {
            if (td?.teachers) setRecommended(td.teachers.slice(0, 3));
          })
          .catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!loadingAuth && user) load();
  }, [loadingAuth, user, load]);

  const notify = (msg: string, celebrate = false) => {
    setToast(msg);
    setErrorMsg("");
    if (celebrate) {
      setConfetti(true);
      setTimeout(() => setConfetti(false), 1100);
    }
    setTimeout(() => setToast(""), 3500);
  };

  const fail = (msg: string) => {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(""), 4000);
  };

  const handleUploadPractice = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("purpose", "practice_submission");
    const res = await fetch("/api/uploads", { method: "POST", body: fd });
    const d = await res.json();
    if (res.ok) {
      setSubFile({ id: d.file.id, originalName: d.file.originalName, mimeType: d.file.mimeType });
      notify(`Attached ${d.file.originalName}`);
    } else fail(d.error || "Upload failed");
  };

  const submitHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHwId) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/student/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          homeworkId: activeHwId,
          notes: subNotes,
          durationMins: subMins,
          mediaFileId: subFile?.id,
          mediaOriginalName: subFile?.originalName,
          mediaMimeType: subFile?.mimeType,
        }),
      });
      if (res.ok) {
        notify("Practice recording submitted! Keep that streak rolling!", true);
        setActiveHwId(null);
        setSubNotes("");
        setSubFile(null);
        load();
      } else fail("Could not submit homework");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelBooking = async (bookingId: string) => {
    if (!confirm("Cancel this lesson booking?")) return;
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", reason: "Cancelled by student" }),
    });
    if (res.ok) {
      notify("Lesson cancelled.");
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      fail(d.error || "Could not cancel booking");
    }
  };

  const submitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleBooking || !rescheduleValue) return;
    const res = await fetch(`/api/bookings/${String(rescheduleBooking.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reschedule",
        newStartUtc: new Date(rescheduleValue).toISOString(),
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      notify("Lesson rescheduled successfully!");
      setRescheduleBooking(null);
      load();
    } else fail(d.error || "Slot unavailable for rescheduling");
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    const res = await fetch("/api/student/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId: reviewBookingId, rating: reviewRating, comment: reviewComment }),
    });
    if (res.ok) {
      notify("Review published! Thanks for supporting your teacher.", true);
      setReviewBookingId(null);
      setReviewComment("");
      load();
    }
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await refreshAuth();
    load();
  };

  const submitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportText.trim().length < 10) return;
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "other", description: reportText.trim() }),
    });
    if (res.ok) {
      setReportText("");
      notify("Support report filed for admin review.");
    }
  };

  const deleteAccount = async () => {
    if (!confirm("Anonymize and deactivate your account? Active sessions will end immediately.")) return;
    const res = await fetch("/api/account", { method: "DELETE" });
    if (res.ok) window.location.href = "/";
  };

  if (loadingAuth || loading) {
    return (
      <DashboardShell
        roleLabel="Student"
        roleTone="student"
        navItems={STUDENT_NAV}
        activeTab={tab}
        onSelectTab={(t) => setTab(t as StudentTab)}
      >
        <PageSkeleton />
      </DashboardShell>
    );
  }

  const profile = (data?.profile || null) as {
    preferred_instruments?: string[];
    skill_level?: string;
    preferred_genres?: string[];
    learning_goals?: string;
  } | null;

  const stats = (data?.stats || {}) as {
    classesAttended?: number;
    practiceHours?: number;
    totalPracticeMins?: number;
    streakDays?: number;
    weeklyGoalMins?: number;
    assignmentsCompleted?: number;
    chordsLearned?: string[];
    milestones?: { date: string; label: string }[];
  };

  const demo = (data?.demoEligibility || null) as {
    eligibleForFreeDemo: boolean;
    reason: string;
    freeDemosUsed: number;
    freeDemosAllowed: number;
    trialExpiresAt: string;
  } | null;

  const bookings = (data?.bookings || []) as Record<string, unknown>[];
  const summaries = (data?.summaries || []) as Record<string, unknown>[];
  const homework = (data?.homework || []) as Record<string, unknown>[];
  const shortlisted = (data?.shortlisted || []) as Record<string, unknown>[];
  const progressSeries = (data?.progressSeries || []) as { date: string; minutes: number }[];
  const payments = (data?.payments || []) as Record<string, unknown>[];
  const notifications = (data?.notifications || []) as Record<string, unknown>[];
  const materials = (data?.materials || []) as Record<string, unknown>[];

  const upcomingBookings = bookings.filter((b) =>
    ["confirmed", "in_progress"].includes(String(b.status))
  );
  const nextLesson = upcomingBookings[0];

  const myTeachersMap = new Map<string, { id: string; name: string; lessons: number; instrument: string }>();
  for (const b of bookings) {
    const tid = String(b.teacher_id);
    const prev = myTeachersMap.get(tid);
    myTeachersMap.set(tid, {
      id: tid,
      name: String(b.teacher_name),
      lessons: (prev?.lessons || 0) + 1,
      instrument: String(b.instrument),
    });
  }
  const myTeachers = Array.from(myTeachersMap.values());

  const weeklyGoalPct = Math.min(
    100,
    Math.round(
      (progressSeries.slice(-7).reduce((a, b) => a + b.minutes, 0) /
        Math.max(1, stats.weeklyGoalMins || 150)) *
        100
    )
  );

  const achievements = [
    { label: "First Lesson", unlocked: (stats.classesAttended || 0) >= 1, tone: "turquoise" as const, desc: "Completed a live class" },
    { label: "Chord Explorer", unlocked: (stats.chordsLearned?.length || 0) >= 4, tone: "purple" as const, desc: "4+ verified chords learned" },
    { label: "Streak Builder", unlocked: (stats.streakDays || 0) >= 3, tone: "yellow" as const, desc: "3+ day practice streak" },
    { label: "Practice Pro", unlocked: (stats.assignmentsCompleted || 0) >= 1, tone: "coral" as const, desc: "Submitted homework clip" },
  ];

  return (
    <DashboardShell
      roleLabel="Student"
      roleTone="student"
      navItems={STUDENT_NAV}
      activeTab={tab}
      onSelectTab={(t) => setTab(t as StudentTab)}
    >
      <ConfettiBurst active={confetti} />

      {/* Joyful Student Welcome Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#5030AD] via-[#7954E8] to-[#FF7185] p-6 sm:p-8 text-white shadow-music">
        <FloatingMusicNotes />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-bold">
                {stats.streakDays ? `🔥 ${stats.streakDays}-day streak` : "Welcome Musician"}
              </span>
              {profile?.skill_level && (
                <span className="px-3 py-1 rounded-full bg-[#FFD45C] text-[#29243A] text-xs font-extrabold capitalize">
                  {profile.skill_level} · {(profile.preferred_instruments || []).join(", ")}
                </span>
              )}
              <AudioWaveform bars={6} colorClass="bg-[#FFD45C]" className="h-4" />
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
              Hey {user?.full_name.split(" ")[0]}, ready to play?
            </h1>
            <p className="text-sm text-white/90">
              {profile?.learning_goals ? `Goal: ${profile.learning_goals} · ` : ""}
              Timezone: <span className="font-mono font-bold">{timezone}</span> · Weekly goal: {weeklyGoalPct}%
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            {nextLesson && (
              <Link
                href={`/classroom/${String(nextLesson.join_room_id)}`}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#42D6C3] hover:bg-[#34C4B2] text-[#142F2C] font-extrabold text-sm shadow-sm transition"
              >
                <VideoCamera size={17} weight="fill" /> Join next class
              </Link>
            )}
            <Link
              href="/teachers"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white text-[#5030AD] hover:bg-[#FFF9F1] font-extrabold text-sm transition"
            >
              Find Teachers
            </Link>
          </div>
        </div>
      </section>

      {toast && <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] px-4 py-3 text-sm font-semibold text-[#0E6E63] animate-pop-in">{toast}</div>}
      {errorMsg && <div className="rounded-2xl bg-[#FFF0F2] border border-[#FFC8D0] px-4 py-3 text-sm font-semibold text-[#C82A46]">{errorMsg}</div>}

      {demo && (
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm ${
            demo.eligibleForFreeDemo
              ? "bg-[#E6FBF8] border-[#A7ECE3] text-[#0E6E63]"
              : "bg-white border-[#EDE3D5] text-[#584F6E]"
          }`}
        >
          <div>
            <div className="font-extrabold">
              {demo.eligibleForFreeDemo
                ? `Trial Active — ${demo.freeDemosAllowed - demo.freeDemosUsed} free intro demo available!`
                : `Free Demo Used (${demo.freeDemosUsed}/${demo.freeDemosAllowed})`}
            </div>
            <div className="text-xs opacity-90 mt-0.5">
              {demo.reason} · Trial ends {new Date(demo.trialExpiresAt).toLocaleDateString()}
            </div>
          </div>
          <Link href="/teachers" className="text-xs font-extrabold text-[#5030AD] underline whitespace-nowrap">
            Book a Demo →
          </Link>
        </div>
      )}

      {/* Secondary Quick Tab Bar */}
      <nav className="flex gap-1.5 overflow-x-auto pb-1">
        {([
          { id: "overview", label: "Overview", icon: BookOpen },
          { id: "bookings", label: `My Classes (${bookings.length})`, icon: CalendarBlank },
          { id: "progress", label: "Learning Progress", icon: ChartBar },
          { id: "homework", label: `Homework (${homework.length})`, icon: UploadSimple },
          { id: "summaries", label: `AI Summaries (${summaries.length})`, icon: Notebook },
          { id: "messages", label: "Messages", icon: Bell },
          { id: "billing", label: "Payments & Files", icon: CreditCard },
          { id: "settings", label: "Profile & Privacy", icon: Bell },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                tab === t.id
                  ? "bg-[#7954E8] text-white shadow-sm"
                  : "bg-white border border-[#EDE3D5] text-[#584F6E] hover:border-[#7954E8]"
              }`}
            >
              <Icon size={14} weight={tab === t.id ? "fill" : "duotone"} /> {t.label}
            </button>
          );
        })}
      </nav>

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <JoyStatCard label="Lessons completed" value={stats.classesAttended || 0} icon={<MusicNotes size={18} weight="fill" />} tone="purple" />
            <JoyStatCard label="Practice hours" value={`${stats.practiceHours || 0}h`} sublabel={`Goal: ${stats.weeklyGoalMins || 150}m / wk`} icon={<Clock size={18} weight="fill" />} tone="sky" />
            <JoyStatCard label="Practice streak" value={`${stats.streakDays || 0}d`} sublabel="Based on real activity" icon={<Fire size={18} weight="fill" />} tone="yellow" />
            <JoyStatCard label="Chords learned" value={stats.chordsLearned?.length || 0} icon={<Trophy size={18} weight="fill" />} tone="turquoise" />
          </div>

          {/* Instrument Categories Quick Discovery */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {INSTRUMENT_TILES.map((inst) => {
              const Icon = inst.icon;
              return (
                <Link
                  key={inst.id}
                  href={`/teachers?instrument=${inst.id}`}
                  className={`rounded-2xl border p-3.5 flex flex-col items-center gap-1.5 text-center transition hover:-translate-y-0.5 shadow-2xs ${inst.cls}`}
                >
                  <Icon size={20} weight="duotone" />
                  <span className="text-xs font-extrabold">{inst.label}</span>
                </Link>
              );
            })}
          </div>

          {/* Weekly Practice Goal */}
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-5 space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-display font-bold text-[#29243A]">Weekly practice goal</span>
              <span className="font-mono font-extrabold text-[#7954E8]">{weeklyGoalPct}%</span>
            </div>
            <div className="h-3.5 rounded-full bg-[#F2EDFF] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7954E8] via-[#FF7185] to-[#FFD45C] transition-all duration-700"
                style={{ width: `${weeklyGoalPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#29243A]">Upcoming lessons</h2>
              {upcomingBookings.length === 0 ? (
                <div className="rounded-2xl bg-[#FFF9F1] border border-dashed border-[#DFD5FF] p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#584F6E]">No upcoming lessons booked yet.</p>
                  <Link href="/teachers" className="inline-block px-4 py-2 rounded-full bg-[#7954E8] text-white text-xs font-bold">
                    Book a Demo
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[#F4ECE1]">
                  {upcomingBookings.slice(0, 4).map((b) => (
                    <div key={String(b.id)} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <MusicianAvatar name={String(b.teacher_name)} size="sm" />
                        <div>
                          <div className="font-bold text-sm text-[#29243A]">{String(b.title)}</div>
                          <div className="text-xs text-[#786F8C] mt-0.5 flex flex-wrap items-center gap-2">
                            <span>{String(b.teacher_name)}</span>
                            <span className="font-mono">{formatDateTimeInTz(String(b.scheduled_start_utc), timezone)}</span>
                            <ColorBadge variant="purple" className="uppercase">{String(b.mode)}</ColorBadge>
                          </div>
                        </div>
                      </div>
                      <Link
                        href={`/classroom/${String(b.join_room_id)}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#29243A] hover:bg-[#5030AD] text-white text-xs font-bold w-fit"
                      >
                        <VideoCamera size={14} weight="fill" /> Join studio
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-[#29243A]">Notifications</h2>
                {notifications.length > 0 && (
                  <button type="button" onClick={markAllRead} className="text-xs font-bold text-[#7954E8] cursor-pointer hover:underline">
                    Mark all read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-[#786F8C]">No notifications yet — events appear here as you book and learn.</p>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto">
                  {notifications.slice(0, 6).map((n) => (
                    <Link
                      key={String(n.id)}
                      href={String(n.link_url || "/student/dashboard")}
                      className={`block rounded-2xl border p-3 text-xs transition ${
                        n.is_read ? "bg-[#FFF9F1]/40 border-[#F4ECE1]" : "bg-[#F2EDFF]/70 border-[#DFD5FF]"
                      }`}
                    >
                      <div className="font-bold text-[#29243A]">{String(n.title)}</div>
                      <div className="text-[#584F6E] mt-0.5">{String(n.body)}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* My Teachers + Recommended Teachers */}
          {myTeachers.length > 0 && (
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h2 className="font-display text-lg font-extrabold text-[#29243A]">My Teachers</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {myTeachers.map((mt) => (
                  <div key={mt.id} className="rounded-2xl bg-[#FFF9F1] border border-[#EDE3D5] p-4 flex items-center gap-3">
                    <MusicianAvatar name={mt.name} size="sm" />
                    <div>
                      <div className="font-bold text-sm text-[#29243A]">{mt.name}</div>
                      <div className="text-xs text-[#786F8C] capitalize">{mt.instrument} · {mt.lessons} class(es)</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(recommended.length > 0 || shortlisted.length > 0) && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-extrabold text-[#29243A]">Recommended teachers</h2>
                <Link href="/teachers" className="text-xs font-bold text-[#7954E8] hover:underline">See all →</Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(shortlisted.length > 0 ? (shortlisted as unknown as RecommendedTeacher[]) : recommended).slice(0, 3).map((t) => (
                  <Link
                    key={t.user_id}
                    href={`/teachers/${t.slug}`}
                    className="rounded-3xl bg-white border border-[#EDE3D5] hover:border-[#7954E8] p-5 shadow-card-soft flex items-start gap-3 transition hover:-translate-y-0.5"
                  >
                    <MusicianAvatar name={t.full_name} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-sm text-[#29243A] truncate">{t.full_name}</div>
                      <div className="text-xs text-[#786F8C] line-clamp-1 mt-0.5">{t.headline}</div>
                      <div className="flex items-center justify-between mt-2.5">
                        <span className="font-mono text-xs font-extrabold text-[#5030AD]">{displayPrice(t.hourly_rate_cents, t.currency)}/hr</span>
                        <ColorBadge variant="yellow" className="font-mono">
                          <Star size={11} weight="fill" className="text-[#F59E0B]" />{" "}
                          {t.avg_rating > 0 ? Number(t.avg_rating).toFixed(1) : "New"}
                        </ColorBadge>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Recently learned chords */}
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
            <h2 className="font-display text-lg font-extrabold text-[#29243A]">Recently learned chords</h2>
            {(stats.chordsLearned || []).length === 0 ? (
              <p className="text-xs text-[#786F8C]">Chords logged during your live studio classes appear here automatically.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(stats.chordsLearned || []).map((c, idx) => (
                  <span
                    key={c}
                    className={`px-3.5 py-1.5 rounded-2xl border font-mono text-sm font-extrabold ${
                      idx % 3 === 0 ? "bg-[#F2EDFF] border-[#DFD5FF] text-[#5030AD]" : idx % 3 === 1 ? "bg-[#E6FBF8] border-[#A7ECE3] text-[#0E6E63]" : "bg-[#FFF0F2] border-[#FFC8D0] text-[#C82A46]"
                    }`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MY CLASSES */}
      {tab === "bookings" && (
        <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft overflow-x-auto">
          {bookings.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-[#584F6E]">No classes booked yet.</p>
              <Link href="/teachers" className="inline-block px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-xs font-bold">
                Find Teachers
              </Link>
            </div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FFF3E4]/60 border-b border-[#EDE3D5] text-xs uppercase text-[#584F6E]">
                <tr>
                  <th className="py-3.5 px-5">Lesson</th>
                  <th className="py-3.5 px-4">Teacher</th>
                  <th className="py-3.5 px-4">Your Time / Teacher Time</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4ECE1]">
                {bookings.map((b) => (
                  <tr key={String(b.id)}>
                    <td className="py-3.5 px-5">
                      <div className="font-bold text-[#29243A]">{String(b.title)}</div>
                      <div className="text-[11px] font-mono text-[#786F8C]">
                        {b.is_free_demo ? "Free Demo" : formatMoney(Number(b.price_cents), String(b.currency))} · {String(b.mode)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#584F6E] font-medium">{String(b.teacher_name)}</td>
                    <td className="py-3.5 px-4 text-xs font-mono">
                      <div className="text-[#29243A] font-semibold">{formatDateTimeInTz(String(b.scheduled_start_utc), timezone)}</div>
                      <div className="text-[#786F8C]">Teacher: {formatDateTimeInTz(String(b.scheduled_start_utc), String(b.teacher_timezone))}</div>
                    </td>
                    <td className="py-3.5 px-4"><StatusPill status={String(b.status)} /></td>
                    <td className="py-3.5 px-5 text-right space-x-1.5 whitespace-nowrap">
                      {["confirmed", "in_progress"].includes(String(b.status)) && (
                        <>
                          <Link href={`/classroom/${String(b.join_room_id)}`} className="px-3 py-1.5 rounded-full bg-[#7954E8] text-white text-xs font-bold">Join</Link>
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleBooking(b);
                              setRescheduleValue(String(b.scheduled_start_utc).slice(0, 16));
                            }}
                            className="px-3 py-1.5 rounded-full border border-[#DFD5FF] text-[#5030AD] text-xs font-bold cursor-pointer"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelBooking(String(b.id))}
                            className="px-3 py-1.5 rounded-full border border-[#FFC8D0] text-[#C82A46] text-xs font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {b.status === "completed" && !b.review_rating && (
                        <button type="button" onClick={() => setReviewBookingId(String(b.id))} className="px-3.5 py-1.5 rounded-full border border-[#DFD5FF] text-[#5030AD] text-xs font-bold cursor-pointer">
                          Rate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* PROGRESS & ACHIEVEMENTS */}
      {tab === "progress" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {achievements.map((ach) => (
              <div
                key={ach.label}
                className={`rounded-3xl border p-5 transition ${
                  ach.unlocked ? "bg-white border-[#DFD5FF] shadow-card-soft" : "bg-[#FFF9F1]/60 border-dashed border-[#EDE3D5] opacity-70"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Trophy size={22} weight={ach.unlocked ? "fill" : "regular"} className={ach.unlocked ? "text-[#F59E0B]" : "text-[#9C92BA]"} />
                  <ColorBadge variant={ach.unlocked ? ach.tone : "neutral"}>{ach.unlocked ? "Unlocked" : "Locked"}</ColorBadge>
                </div>
                <div className="font-display font-bold text-[#29243A]">{ach.label}</div>
                <div className="text-xs text-[#786F8C] mt-0.5">{ach.desc}</div>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-[#29243A]">Practice minutes trend</h2>
              <ColorBadge variant="purple" className="font-mono">Goal: {stats.weeklyGoalMins || 150}m / wk</ColorBadge>
            </div>
            {progressSeries.length === 0 ? (
              <p className="text-sm text-[#786F8C] py-10 text-center">
                No practice logs recorded yet. Complete a lesson or submit homework to see real charts here.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={progressSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EDE3D5" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#786F8C" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#786F8C" }} />
                    <Tooltip />
                    <Bar dataKey="minutes" fill="#7954E8" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h3 className="font-display font-extrabold text-[#29243A]">Chords learned ({stats.chordsLearned?.length || 0})</h3>
              {(stats.chordsLearned || []).length === 0 ? (
                <p className="text-xs text-[#786F8C]">No chords logged yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(stats.chordsLearned || []).map((c, idx) => (
                    <span key={c} className={`px-3.5 py-1.5 rounded-2xl border font-mono text-sm font-extrabold ${
                      idx % 3 === 0 ? "bg-[#F2EDFF] border-[#DFD5FF] text-[#5030AD]" : idx % 3 === 1 ? "bg-[#E6FBF8] border-[#A7ECE3] text-[#0E6E63]" : "bg-[#FFF0F2] border-[#FFC8D0] text-[#C82A46]"
                    }`}>{c}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h3 className="font-display font-extrabold text-[#29243A]">Milestones</h3>
              {(stats.milestones || []).length === 0 ? (
                <p className="text-xs text-[#786F8C]">Milestones unlock from real lessons and submissions.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {(stats.milestones || []).map((m, i) => (
                    <li key={i} className="flex items-center justify-between border-b border-[#F4ECE1] pb-2 last:border-0">
                      <span className="flex items-center gap-2 text-[#29243A] font-medium">
                        <CheckCircle size={17} weight="fill" className="text-[#42D6C3]" /> {m.label}
                      </span>
                      <span className="text-xs font-mono text-[#786F8C]">{m.date}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HOMEWORK */}
      {tab === "homework" && (
        <div className="space-y-4">
          {homework.length === 0 ? (
            <div className="rounded-3xl bg-white border border-dashed border-[#DFD5FF] p-10 text-center text-sm text-[#584F6E]">
              No homework assigned yet. Approved lesson summaries and teacher assignments will appear here.
            </div>
          ) : (
            homework.map((h) => (
              <div key={String(h.id)} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-display font-bold text-lg text-[#29243A]">{String(h.title)}</div>
                    <div className="text-xs text-[#786F8C] flex items-center gap-2.5 mt-0.5">
                      <span>By {String(h.teacher_name)}</span>
                      <span className="inline-flex items-center gap-1"><Clock size={12} /> {String(h.recommended_mins)} mins/day</span>
                      {h.target_bpm ? <ColorBadge variant="sky" className="font-mono">{String(h.target_bpm)} BPM</ColorBadge> : null}
                    </div>
                  </div>
                  <StatusPill status={String(h.status)} />
                </div>
                <p className="text-sm text-[#584F6E] whitespace-pre-line">{String(h.instructions)}</p>
                {h.last_feedback ? (
                  <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] p-3.5 text-xs text-[#0E6E63]">
                    <strong>Teacher feedback ({String(h.last_score)}/5):</strong> {String(h.last_feedback)}
                  </div>
                ) : null}
                {h.status === "assigned" && (
                  <button
                    type="button"
                    onClick={() => setActiveHwId(String(h.id))}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-xs font-bold cursor-pointer"
                  >
                    <UploadSimple size={15} /> Submit practice recording
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* AI LESSON SUMMARIES */}
      {tab === "summaries" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {summaries.length === 0 ? (
            <div className="md:col-span-2 rounded-3xl bg-white border border-dashed border-[#DFD5FF] p-10 text-center text-sm text-[#584F6E]">
              No approved lesson summaries yet. Your teacher reviews and approves each report after class before sharing it here.
            </div>
          ) : (
            summaries.map((s) => (
              <div key={String(s.id)} className="rounded-3xl bg-white border border-[#EDE3D5] hover:border-[#7954E8] shadow-card-soft p-6 space-y-3 transition">
                <div className="flex items-center justify-between text-xs font-mono">
                  <ColorBadge variant="coral" className="uppercase">{String(s.instrument)}</ColorBadge>
                  <span className="text-[#786F8C]">{new Date(String(s.lesson_date)).toLocaleDateString()} · {String(s.duration_mins)}m</span>
                </div>
                <div className="font-display font-bold text-[#29243A] text-lg">With {String(s.teacher_name)}</div>
                <div className="flex flex-wrap gap-1.5">
                  {((s.chords_covered as string[]) || []).map((c) => (
                    <ColorBadge key={c} variant="purple" className="font-mono font-bold">{c}</ColorBadge>
                  ))}
                </div>
                <Link href={`/classroom/${String(s.room_id)}/report`} className="inline-block text-sm font-bold text-[#7954E8] hover:underline pt-2">
                  Open Practice Journal, flashcards & quiz →
                </Link>
              </div>
            ))
          )}
        </div>
      )}

      {/* MESSAGES */}
      {tab === "messages" && <MessagesPanel />}

      {/* BILLING & FILES */}
      {tab === "billing" && (
        <div className="space-y-6">
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3 overflow-x-auto">
            <h2 className="font-display font-extrabold text-[#29243A]">Payment history</h2>
            {payments.length === 0 ? (
              <p className="text-sm text-[#786F8C]">No payment transactions yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#EDE3D5] text-xs uppercase text-[#786F8C]">
                  <tr><th className="py-2 pr-4">Date</th><th className="py-2 pr-4">Purpose</th><th className="py-2 pr-4">Provider</th><th className="py-2 pr-4">Amount</th><th className="py-2">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-[#F4ECE1]">
                  {payments.map((p) => (
                    <tr key={String(p.id)}>
                      <td className="py-2.5 pr-4 text-xs font-mono">{new Date(String(p.created_at)).toLocaleDateString()}</td>
                      <td className="py-2.5 pr-4 capitalize">{String(p.purpose).replace(/_/g, " ")}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs uppercase">{String(p.provider)}</td>
                      <td className="py-2.5 pr-4 font-mono font-extrabold">{formatMoney(Number(p.total_cents), String(p.currency))}</td>
                      <td className="py-2.5"><StatusPill status={String(p.status)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
            <h2 className="font-display font-extrabold text-[#29243A]">Downloadable learning materials</h2>
            {materials.length === 0 ? (
              <p className="text-sm text-[#786F8C]">Shared sheets, PDFs, and practice charts appear here after lessons.</p>
            ) : (
              materials.map((m) => (
                <div key={String(m.id)} className="flex items-center justify-between py-2.5 border-b border-[#F4ECE1] last:border-0 text-sm">
                  <div>
                    <div className="font-bold text-[#29243A]">{String(m.title)}</div>
                    <div className="text-xs text-[#786F8C]">{String(m.teacher_name)} · {String(m.material_type)}</div>
                  </div>
                  {m.storage_key ? (
                    <a href={`/api/uploads/${String(m.storage_key)}`} className="text-xs font-bold text-[#7954E8] inline-flex items-center gap-1"><DownloadSimple size={14} /> Download</a>
                  ) : m.external_url ? (
                    <a href={String(m.external_url)} target="_blank" rel="noreferrer" className="text-xs font-bold text-[#7954E8]">Open</a>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PROFILE & PRIVACY */}
      {tab === "settings" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3 md:col-span-2">
            <h2 className="font-display font-extrabold text-[#29243A]">Student profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="rounded-2xl bg-[#FFF9F1] p-3.5 border border-[#EDE3D5]"><div className="text-[11px] uppercase text-[#786F8C] font-bold">Name</div><div className="font-bold mt-0.5">{user?.full_name}</div></div>
              <div className="rounded-2xl bg-[#FFF9F1] p-3.5 border border-[#EDE3D5]"><div className="text-[11px] uppercase text-[#786F8C] font-bold">Email</div><div className="font-mono text-xs mt-0.5">{user?.email}</div></div>
              <div className="rounded-2xl bg-[#FFF9F1] p-3.5 border border-[#EDE3D5]"><div className="text-[11px] uppercase text-[#786F8C] font-bold">Timezone / Country</div><div className="font-mono text-xs mt-0.5">{user?.timezone} · {user?.country_code}</div></div>
            </div>
            <Link href="/onboarding" className="inline-block text-xs font-bold text-[#7954E8] underline pt-1">
              Update learning preferences →
            </Link>
          </div>
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
            <h2 className="font-display font-extrabold text-[#29243A]">Report an issue or dispute</h2>
            <form onSubmit={submitDispute} className="space-y-3">
              <textarea rows={3} value={reportText} onChange={(e) => setReportText(e.target.value)} placeholder="Describe any lesson, billing, or conduct concern..." className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-full bg-[#29243A] text-white text-xs font-bold cursor-pointer">Submit report</button>
            </form>
          </div>
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
            <h2 className="font-display font-extrabold text-[#29243A]">Data privacy & portability</h2>
            <p className="text-xs text-[#584F6E] leading-relaxed">Export your profile, lessons, summaries, homework, and progress records as JSON, or anonymize and close your account.</p>
            <div className="flex flex-wrap gap-2">
              <a href="/api/account/export" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#DFD5FF] text-xs font-bold text-[#5030AD]">
                <DownloadSimple size={15} /> Export JSON
              </a>
              <button type="button" onClick={deleteAccount} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#FFC8D0] bg-[#FFF0F2] text-xs font-bold text-[#C82A46] cursor-pointer">
                <Trash size={15} /> Delete account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Homework Submission Modal */}
      {activeHwId && (
        <div className="fixed inset-0 z-50 bg-[#29243A]/55 flex items-center justify-center p-4">
          <form onSubmit={submitHomework} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-music">
            <h2 className="font-display text-lg font-extrabold text-[#29243A]">Submit practice recording</h2>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#584F6E]">Practice duration (minutes)</label>
              <input type="number" min={1} max={180} value={subMins} onChange={(e) => setSubMins(Number(e.target.value))} className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#584F6E]">Audio / video clip (optional)</label>
              <input type="file" accept=".mp3,.wav,.m4a,.mp4,.webm,.ogg,.mov" onChange={handleUploadPractice} className="block w-full text-xs text-[#584F6E]" />
              {subFile && <p className="text-xs text-[#0F9D8C] font-bold">Attached: {subFile.originalName}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#584F6E]">Notes for your teacher</label>
              <textarea rows={3} value={subNotes} onChange={(e) => setSubNotes(e.target.value)} placeholder="What felt great? Where did you pause?" className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveHwId(null)} className="px-4 py-2 rounded-full border border-[#EDE3D5] text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting} className="px-5 py-2 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">{submitting ? "Sending…" : "Submit homework"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleBooking && (
        <div className="fixed inset-0 z-50 bg-[#29243A]/55 flex items-center justify-center p-4">
          <form onSubmit={submitReschedule} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-music">
            <h2 className="font-display text-lg font-extrabold text-[#29243A]">Reschedule lesson</h2>
            <p className="text-xs text-[#584F6E]">{String(rescheduleBooking.title)}</p>
            <input type="datetime-local" required value={rescheduleValue} onChange={(e) => setRescheduleValue(e.target.value)} className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRescheduleBooking(null)} className="px-4 py-2 rounded-full border border-[#EDE3D5] text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">Save new time</button>
            </div>
          </form>
        </div>
      )}

      {/* Review Modal */}
      {reviewBookingId && (
        <div className="fixed inset-0 z-50 bg-[#29243A]/55 flex items-center justify-center p-4">
          <form onSubmit={submitReview} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-music">
            <h2 className="font-display text-lg font-extrabold text-[#29243A]">Rate your lesson</h2>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((r) => (
                <button key={r} type="button" onClick={() => setReviewRating(r)} className={`p-2.5 rounded-2xl border cursor-pointer ${reviewRating >= r ? "border-[#FFD45C] bg-[#FFF7DA] text-[#F59E0B]" : "border-[#EDE3D5] text-[#DFD5FF]"}`}>
                  <Star size={22} weight="fill" />
                </button>
              ))}
            </div>
            <textarea rows={3} value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="How did the live chord visuals help your session?" className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewBookingId(null)} className="px-4 py-2 rounded-full border border-[#EDE3D5] text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">Publish review</button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
