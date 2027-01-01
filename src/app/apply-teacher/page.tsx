"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle, Clock, FileArrowUp, VideoCamera, WarningCircle } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ColorBadge, StatusPill } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { COUNTRY_CATALOG, GENRE_CATALOG, INSTRUMENT_CATALOG, LANGUAGE_OPTIONS, TIMEZONE_OPTIONS } from "@/lib/config/brand";
import { formatDateTimeInTz } from "@/lib/utils";

const STAGES = [
  { key: "submitted", label: "Submitted" },
  { key: "documents_under_review", label: "Doc review" },
  { key: "interview_scheduled", label: "Audition booked" },
  { key: "interview_completed", label: "Audition done" },
  { key: "approved", label: "Decision" },
];

export default function ApplyTeacherPage() {
  const { user, refreshAuth, timezone } = useApp();
  const [existingApp, setExistingApp] = useState<Record<string, unknown> | null>(null);
  const [interview, setInterview] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneE164, setPhoneE164] = useState("+14155550199");
  const [countryCode, setCountryCode] = useState("US");
  const [tz, setTz] = useState("America/New_York");
  const [introVideoUrl, setIntroVideoUrl] = useState("");
  const [instruments, setInstruments] = useState<string[]>(["guitar"]);
  const [genres, setGenres] = useState<string[]>(["Acoustic & Folk", "Pop"]);
  const [experienceYears, setExperienceYears] = useState(5);
  const [certificationsSummary, setCertificationsSummary] = useState("");
  const [languages, setLanguages] = useState<string[]>(["en"]);
  const [portfolioLink, setPortfolioLink] = useState("");
  const [preferredFormat, setPreferredFormat] = useState<"private" | "group" | "both">("both");
  const [expectedHourlyRateUsd, setExpectedHourlyRateUsd] = useState(50);
  const [bio, setBio] = useState("");
  const [qualFileId, setQualFileId] = useState<string | undefined>();
  const [qualFileName, setQualFileName] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    setFullName(user.full_name);
    setEmail(user.email);
    setCountryCode(user.country_code || "US");
    setTz(user.timezone || "UTC");
    fetch("/api/teacher/application")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.application) { setExistingApp(d.application); setInterview(d.interview || null); }
      })
      .finally(() => setLoading(false));
  }, [user]);

  const toggle = (list: string[], item: string, setter: (v: string[]) => void) =>
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "qualification");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setQualFileId(data.file.id);
      setQualFileName(data.file.originalName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { setError("Please sign in or register first."); return; }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/teacher/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName, email, phoneE164, countryCode, timezone: tz,
          introVideoUrl: introVideoUrl.trim() || undefined,
          instruments, genres, experienceYears, certificationsSummary, languages,
          portfolioLinks: portfolioLink.trim() ? [portfolioLink.trim()] : [],
          preferredFormat, expectedHourlyRateUsd, currency: "USD", bio,
          qualificationFileId: qualFileId, qualificationFileName: qualFileName,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Submission failed"); return; }
      setSuccess("Application submitted! We will review your credentials and schedule your live audition.");
      await refreshAuth();
      const reload = await fetch("/api/teacher/application").then((r) => r.json());
      setExistingApp(reload.application);
    } finally {
      setSubmitting(false);
    }
  };

  const currentStageIdx = existingApp
    ? ["submitted", "documents_under_review", "interview_scheduled", "interview_completed"].includes(String(existingApp.status))
      ? STAGES.findIndex((s) => s.key === String(existingApp.status))
      : 4
    : -1;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F1]">
      <SiteHeader />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 pb-24 lg:pb-12 space-y-8">
        <section className="rounded-3xl bg-gradient-to-r from-[#5030AD] via-[#7954E8] to-[#42D6C3] p-7 sm:p-9 text-white shadow-music space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-white/20 text-xs font-bold uppercase">Educator Admissions</span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold">Teach on our global stage</h1>
          <p className="text-sm text-white/90 max-w-2xl">Every teacher completes credential review and a scored live video audition before going live in the marketplace.</p>
        </section>

        {!user && !loading && (
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-[#29243A]">Sign in to start or track your application</h2>
              <p className="text-sm text-[#584F6E]">Create a teacher applicant account to upload documents.</p>
            </div>
            <div className="flex gap-2">
              <Link href="/auth/login" className="px-4 py-2 rounded-full border border-[#DFD5FF] text-sm font-bold text-[#5030AD]">Sign in</Link>
              <Link href="/auth/register" className="px-5 py-2 rounded-full bg-[#7954E8] text-white text-sm font-bold">Register</Link>
            </div>
          </div>
        )}

        {existingApp && (
          <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-[#786F8C]">ID: {String(existingApp.id)}</div>
                <div className="flex items-center gap-2.5 mt-1">
                  <h2 className="font-display text-xl font-extrabold text-[#29243A]">Application Status</h2>
                  <StatusPill status={String(existingApp.status)} />
                </div>
              </div>
              {existingApp.status === "approved" && (
                <Link href="/teacher" className="px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold">Open Teacher Studio</Link>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {STAGES.map((st, idx) => {
                const done = idx < currentStageIdx || existingApp.status === "approved";
                const active = idx === currentStageIdx && existingApp.status !== "approved";
                return (
                  <div key={st.key} className={`rounded-2xl border p-3 text-xs font-bold ${done ? "bg-[#E6FBF8] border-[#A7ECE3] text-[#0E6E63]" : active ? "bg-[#FFF6D6] border-[#FFE08A] text-[#805B00]" : "bg-[#FFF9F1] border-[#EDE3D5] text-[#786F8C]"}`}>
                    <div className="flex items-center gap-1 font-mono text-[10px] mb-1">
                      {done ? <CheckCircle size={13} weight="fill" /> : <Clock size={13} />} {idx + 1}
                    </div>
                    {st.label}
                  </div>
                );
              })}
            </div>

            {interview && (
              <div className="rounded-2xl bg-[#141024] border border-[#362B5C] text-[#FAF7FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <ColorBadge variant="turquoise" className="border-none bg-[#42D6C3]/20 text-[#42D6C3]">
                    <VideoCamera size={13} /> Live Audition Room
                  </ColorBadge>
                  <div className="text-sm font-bold pt-1">{formatDateTimeInTz(String(interview.scheduled_start_utc), timezone)} ({timezone})</div>
                </div>
                <Link href={`/classroom/${String(interview.room_id)}`} className="px-5 py-2.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-sm font-bold whitespace-nowrap text-center">
                  Join Audition Room
                </Link>
              </div>
            )}
          </section>
        )}

        {(!existingApp || existingApp.status === "resubmission_requested") && (
          <form onSubmit={handleSubmit} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-7 space-y-6">
            <h2 className="font-display text-xl font-extrabold text-[#29243A]">Instructor application</h2>
            {error && <div className="flex items-center gap-2 rounded-2xl border border-[#FFC8D0] bg-[#FFF0F2] p-3 text-sm text-[#C82A46]"><WarningCircle size={18} /> {error}</div>}
            {success && <div className="flex items-center gap-2 rounded-2xl border border-[#A7ECE3] bg-[#E6FBF8] p-3 text-sm text-[#0E6E63]"><CheckCircle size={18} weight="fill" /> {success}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Full name</label><input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm" /></div>
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Email</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm" /></div>
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Phone (E.164)</label><input required value={phoneE164} onChange={(e) => setPhoneE164(e.target.value)} placeholder="+442079460958" className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm font-mono" /></div>
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Country</label><select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white">{COUNTRY_CATALOG.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></div>
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Timezone</label><select value={tz} onChange={(e) => setTz(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white font-mono">{TIMEZONE_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Expected hourly rate (USD)</label><input type="number" min={10} max={400} required value={expectedHourlyRateUsd} onChange={(e) => setExpectedHourlyRateUsd(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm font-mono" /></div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Experience (years)</label><input type="number" min={0} max={60} required value={experienceYears} onChange={(e) => setExperienceYears(Number(e.target.value))} className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm font-mono" /></div>
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Preferred format</label><select value={preferredFormat} onChange={(e) => setPreferredFormat(e.target.value as "private" | "group" | "both")} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white"><option value="both">Private & Group</option><option value="private">Private 1:1</option><option value="group">Group workshops</option></select></div>
            </div>

            <div className="space-y-2"><div className="text-sm font-bold text-[#29243A]">Instruments taught</div><div className="flex flex-wrap gap-2">{INSTRUMENT_CATALOG.map((i) => <button key={i.id} type="button" onClick={() => toggle(instruments, i.id, setInstruments)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${instruments.includes(i.id) ? "bg-[#7954E8] text-white border-[#7954E8]" : "bg-white text-[#584F6E] border-[#EDE3D5]"}`}>{i.name}</button>)}</div></div>
            <div className="space-y-2"><div className="text-sm font-bold text-[#29243A]">Genres</div><div className="flex flex-wrap gap-2">{GENRE_CATALOG.map((g) => <button key={g} type="button" onClick={() => toggle(genres, g, setGenres)} className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${genres.includes(g) ? "bg-[#FF7185] text-white border-[#FF7185]" : "bg-white text-[#584F6E] border-[#EDE3D5]"}`}>{g}</button>)}</div></div>
            <div className="space-y-2"><div className="text-sm font-bold text-[#29243A]">Languages</div><div className="flex flex-wrap gap-2">{LANGUAGE_OPTIONS.map((l) => <button key={l.code} type="button" onClick={() => toggle(languages, l.code, setLanguages)} className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${languages.includes(l.code) ? "bg-[#42D6C3] text-[#142F2C] border-[#42D6C3]" : "bg-white text-[#584F6E] border-[#EDE3D5]"}`}>{l.name}</button>)}</div></div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Intro video URL</label><input type="url" value={introVideoUrl} onChange={(e) => setIntroVideoUrl(e.target.value)} placeholder="https://..." className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm" /></div>
              <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Portfolio link</label><input type="url" value={portfolioLink} onChange={(e) => setPortfolioLink(e.target.value)} placeholder="https://youtube.com/..." className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm" /></div>
            </div>

            <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Certifications & qualifications</label><input required value={certificationsSummary} onChange={(e) => setCertificationsSummary(e.target.value)} placeholder="e.g., MM Piano Performance — Berklee" className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2.5 text-sm" /></div>
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-[#29243A] flex items-center gap-1.5"><FileArrowUp size={16} className="text-[#7954E8]" /> Upload credential (stored privately)</label>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={handleFileUpload} className="block w-full text-sm text-[#584F6E] file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-[#F2EDFF] file:text-[#5030AD]" />
              {uploading && <p className="text-xs text-[#786F8C]">Uploading…</p>}
              {qualFileName && <p className="text-xs text-[#0F9D8C] font-bold">Uploaded: {qualFileName}</p>}
            </div>
            <div className="space-y-1"><label className="block text-sm font-bold text-[#29243A]">Teaching bio</label><textarea required minLength={20} rows={4} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Share your musical journey and teaching philosophy…" className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-3 text-sm" /></div>

            <button type="submit" disabled={submitting || !user} className="px-7 py-3.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] disabled:opacity-50 text-white text-sm font-extrabold shadow-lg shadow-[#7954E8]/25 cursor-pointer">
              {submitting ? "Submitting…" : "Submit teacher application"}
            </button>
          </form>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
