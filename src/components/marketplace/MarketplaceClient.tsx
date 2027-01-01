"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookmarkSimple,
  CheckCircle,
  Metronome,
  Globe,
  Guitar,
  MagnifyingGlass,
  Microphone,
  MusicNotes,
  PianoKeys,
  Scales,
  SlidersHorizontal,
  Star,
  Users,
  Waveform,
  X,
} from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ColorBadge, MusicianAvatar } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { COUNTRY_CATALOG, GENRE_CATALOG, INSTRUMENT_CATALOG, LANGUAGE_OPTIONS } from "@/lib/config/brand";
import { formatDateTimeInTz } from "@/lib/utils";

interface TeacherCard {
  user_id: string;
  slug: string;
  full_name: string;
  headline: string;
  country_code: string;
  timezone: string;
  instruments: string[];
  genres: string[];
  languages: string[];
  skill_levels_taught: string[];
  experience_years: number;
  teaching_format: string;
  currency: string;
  hourly_rate_cents: number;
  demo_price_cents: number;
  avg_rating: number;
  review_count: number;
  total_students: number;
  is_shortlisted: boolean;
}

interface GroupClassItem {
  id: string;
  room_id: string;
  teacher_id: string;
  teacher_name: string;
  title: string;
  instrument: string;
  skill_level: string;
  scheduled_start_utc: string;
  duration_mins: number;
  max_students: number;
  enrolled_count: number;
  price_cents: number;
  currency: string;
}

const BROWSE_CATEGORIES = [
  { key: "guitar", label: "Learn Guitar", mode: "instrument" as const, icon: Guitar, cls: "bg-[#FFF0F2] text-[#C82A46] border-[#FFC8D0]" },
  { key: "piano", label: "Learn Piano", mode: "instrument" as const, icon: PianoKeys, cls: "bg-[#F2EDFF] text-[#5030AD] border-[#DFD5FF]" },
  { key: "violin", label: "Learn Violin", mode: "instrument" as const, icon: MusicNotes, cls: "bg-[#FFF7DA] text-[#8C6500] border-[#FFE08A]" },
  { key: "vocals", label: "Vocal Training", mode: "instrument" as const, icon: Microphone, cls: "bg-[#E6FBF8] text-[#0E6E63] border-[#A7ECE3]" },
  { key: "Electronic / Synth", label: "Music Production", mode: "genre" as const, icon: SlidersHorizontal, cls: "bg-[#EBF6FF] text-[#175B96] border-[#BCE0FD]" },
  { key: "Jazz", label: "Music Theory", mode: "genre" as const, icon: Waveform, cls: "bg-[#F2EDFF] text-[#5030AD] border-[#DFD5FF]" },
  { key: "drums", label: "Drums & Percussion", mode: "instrument" as const, icon: Metronome, cls: "bg-[#FFF0F2] text-[#C82A46] border-[#FFC8D0]" },
];

export function MarketplaceClient() {
  const { user, displayPrice, timezone, dict } = useApp();
  const [teachers, setTeachers] = useState<TeacherCard[]>([]);
  const [groupClasses, setGroupClasses] = useState<GroupClassItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [toast, setToast] = useState("");

  const [q, setQ] = useState("");
  const [instrument, setInstrument] = useState("");
  const [genre, setGenre] = useState("");
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [level, setLevel] = useState("");
  const [format, setFormat] = useState("");
  const [minExperience, setMinExperience] = useState("");
  const [minRating, setMinRating] = useState("");
  const [maxPriceUsd, setMaxPriceUsd] = useState("");
  const [day, setDay] = useState("");
  const [sort, setSort] = useState("rating");

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("instrument")) setInstrument(sp.get("instrument")!);
    if (sp.get("genre")) setGenre(sp.get("genre")!);
  }, []);

  const fetchTeachers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (instrument) params.set("instrument", instrument);
      if (genre) params.set("genre", genre);
      if (country) params.set("country", country);
      if (language) params.set("language", language);
      if (level) params.set("level", level);
      if (format) params.set("format", format);
      if (minExperience) params.set("minExperience", minExperience);
      if (minRating) params.set("minRating", minRating);
      if (maxPriceUsd) params.set("maxPriceUsd", maxPriceUsd);
      if (day) params.set("day", day);
      params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", "12");

      const res = await fetch(`/api/teachers?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load teachers");
      const data = await res.json();
      setTeachers(data.teachers || []);
      setGroupClasses(data.groupClasses || []);
      setTotal(data.total ?? (data.teachers?.length || 0));
      setTotalPages(data.totalPages || 1);
    } catch {
      setError("Could not load instructors. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [q, instrument, genre, country, language, level, format, minExperience, minRating, maxPriceUsd, day, sort, page]);

  useEffect(() => {
    const t = setTimeout(fetchTeachers, 150);
    return () => clearTimeout(t);
  }, [fetchTeachers]);

  const clearFilters = () => {
    setQ(""); setInstrument(""); setGenre(""); setCountry(""); setLanguage("");
    setLevel(""); setFormat(""); setMinExperience(""); setMinRating("");
    setMaxPriceUsd(""); setDay(""); setSort("rating"); setPage(1);
  };

  const applyCategory = (cat: (typeof BROWSE_CATEGORIES)[number]) => {
    setPage(1);
    if (cat.mode === "instrument") {
      setGenre("");
      setInstrument(instrument === cat.key ? "" : cat.key);
    } else {
      setInstrument("");
      setGenre(genre === cat.key ? "" : cat.key);
    }
  };

  const toggleShortlist = async (teacherId: string) => {
    if (!user) {
      setToast("Sign in as a student to shortlist teachers.");
      return;
    }
    const res = await fetch("/api/student/shortlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teacherId }),
    });
    if (res.ok) {
      const data = await res.json();
      setTeachers((prev) =>
        prev.map((t) => (t.user_id === teacherId ? { ...t, is_shortlisted: data.shortlisted } : t))
      );
      setToast(data.shortlisted ? "Added to your shortlist!" : "Removed from shortlist");
      setTimeout(() => setToast(""), 2400);
    }
  };

  const toggleCompare = (teacherId: string) => {
    setCompareIds((prev) =>
      prev.includes(teacherId) ? prev.filter((id) => id !== teacherId) : prev.length < 3 ? [...prev, teacherId] : prev
    );
  };

  const bookGroupClass = async (gc: GroupClassItem) => {
    if (!user) {
      window.location.href = "/auth/login?next=/teachers";
      return;
    }
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teacherId: gc.teacher_id,
        mode: "group",
        groupClassId: gc.id,
        isDemo: false,
        scheduledStartUtc: gc.scheduled_start_utc,
        durationMins: gc.duration_mins,
        instrument: gc.instrument,
        studentTimezone: timezone,
        idempotencyKey: `grp_${gc.id}_${user.id}_${Date.now()}`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast(data.error || "Booking failed");
      return;
    }
    if (data.payment?.clientAction === "sandbox_confirm") {
      const cRes = await fetch("/api/payments/sandbox-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: data.payment.id, outcome: "succeed" }),
      });
      if (cRes.ok) {
        setToast(`You're in! Joined "${gc.title}" (Sandbox payment confirmed).`);
        fetchTeachers();
      }
    }
  };

  const comparedTeachers = teachers.filter((t) => compareIds.includes(t.user_id));

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F1]">
      <SiteHeader />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 pb-24 lg:pb-12 space-y-8">
        <section className="rounded-3xl bg-gradient-to-r from-[#5030AD] via-[#7954E8] to-[#FF7185] p-7 sm:p-9 text-white shadow-music flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-block px-3 py-1 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider">
              Global Music Marketplace
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">{dict.marketplace.title}</h1>
            <p className="text-sm text-white/90">{dict.marketplace.subtitle}</p>
          </div>
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCompare(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FFD45C] text-[#29243A] text-sm font-extrabold shadow-sm cursor-pointer"
            >
              <Scales size={17} weight="bold" />
              Compare ({compareIds.length}/3)
            </button>
          )}
        </section>

        <section className="flex gap-2.5 overflow-x-auto pb-2" aria-label="Music categories">
          {BROWSE_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active =
              (cat.mode === "instrument" && instrument === cat.key) ||
              (cat.mode === "genre" && genre === cat.key);
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => applyCategory(cat)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  active
                    ? "bg-[#7954E8] text-white border-[#5030AD] shadow-md shadow-[#7954E8]/25 -translate-y-0.5"
                    : `${cat.cls} hover:-translate-y-0.5`
                }`}
              >
                <Icon size={16} weight="duotone" />
                {cat.label}
              </button>
            );
          })}
        </section>

        {toast && (
          <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] px-4 py-3 text-sm font-semibold text-[#0E6E63] flex items-center justify-between animate-pop-in">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast("")} className="cursor-pointer"><X size={16} /></button>
          </div>
        )}

        <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <MagnifyingGlass size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7954E8]" />
              <input
                value={q}
                onChange={(e) => { setQ(e.target.value); setPage(1); }}
                placeholder={dict.marketplace.searchPlaceholder}
                aria-label="Search teachers"
                className="w-full rounded-2xl border border-[#DFD5FF] bg-[#FFF9F1]/60 pl-10 pr-4 py-2.5 text-sm font-medium focus:border-[#7954E8] focus:bg-white focus:outline-none"
              />
            </div>
            <select aria-label="Instrument filter" value={instrument} onChange={(e) => { setInstrument(e.target.value); setPage(1); }} className="md:col-span-2 rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white font-medium">
              <option value="">All instruments</option>
              {INSTRUMENT_CATALOG.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
            <select aria-label="Genre filter" value={genre} onChange={(e) => { setGenre(e.target.value); setPage(1); }} className="md:col-span-2 rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white font-medium">
              <option value="">All genres</option>
              {GENRE_CATALOG.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <select aria-label="Sort teachers" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="md:col-span-3 rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white font-bold text-[#5030AD]">
              <option value="rating">Sort: Highest rated</option>
              <option value="price_asc">Price: Low to high</option>
              <option value="price_desc">Price: High to low</option>
              <option value="experience">Most experienced</option>
              <option value="students">Most students</option>
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-2 border-t border-[#F4ECE1]">
            <select aria-label="Country filter" value={country} onChange={(e) => { setCountry(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Country</option>
              {COUNTRY_CATALOG.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
            <select aria-label="Language filter" value={language} onChange={(e) => { setLanguage(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Language</option>
              {LANGUAGE_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
            <select aria-label="Skill level filter" value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Skill level</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            <select aria-label="Class format filter" value={format} onChange={(e) => { setFormat(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Any format</option>
              <option value="private">Private 1:1</option>
              <option value="group">Group classes</option>
            </select>
            <select aria-label="Minimum experience filter" value={minExperience} onChange={(e) => { setMinExperience(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Experience</option>
              <option value="5">5+ years</option>
              <option value="8">8+ years</option>
              <option value="10">10+ years</option>
            </select>
            <select aria-label="Minimum rating filter" value={minRating} onChange={(e) => { setMinRating(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Any rating</option>
              <option value="4">4.0+ stars</option>
              <option value="4.5">4.5+ stars</option>
            </select>
            <select aria-label="Maximum price filter" value={maxPriceUsd} onChange={(e) => { setMaxPriceUsd(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Max price</option>
              <option value="30">Under $30/hr</option>
              <option value="50">Under $50/hr</option>
              <option value="80">Under $80/hr</option>
            </select>
            <select aria-label="Availability day filter" value={day} onChange={(e) => { setDay(e.target.value); setPage(1); }} className="rounded-xl border border-[#EDE3D5] px-2.5 py-1.5 text-xs bg-[#FFF9F1]">
              <option value="">Any day</option>
              <option value="1">Monday</option>
              <option value="2">Tuesday</option>
              <option value="3">Wednesday</option>
              <option value="4">Thursday</option>
              <option value="5">Friday</option>
              <option value="6">Saturday</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs text-[#584F6E]">
            <span className="font-semibold">
              {loading ? "Discovering teachers…" : `${total} verified educator${total === 1 ? "" : "s"} available`}
            </span>
            <button type="button" onClick={clearFilters} className="font-bold text-[#7954E8] hover:underline cursor-pointer">
              {dict.marketplace.clearFilters}
            </button>
          </div>
        </section>

        {error ? (
          <div className="rounded-3xl border border-[#FFC8D0] bg-[#FFF0F2] p-6 text-sm font-medium text-[#C82A46]">{error}</div>
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => <div key={i} className="h-72 rounded-3xl bg-white border border-[#EDE3D5] animate-pulse" />)}
          </div>
        ) : teachers.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[#DFD5FF] bg-white p-12 text-center space-y-4">
            <div className="text-3xl">🎵</div>
            <p className="text-[#29243A] font-display font-bold text-lg">{dict.marketplace.noResults}</p>
            <button type="button" onClick={clearFilters} className="px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold cursor-pointer">
              {dict.marketplace.clearFilters}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {teachers.map((t) => {
                const inCompare = compareIds.includes(t.user_id);
                return (
                  <article key={t.user_id} className="rounded-3xl bg-white border border-[#EDE3D5] hover:border-[#7954E8] shadow-card-soft hover:shadow-music-hover hover:-translate-y-1 transition-all p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <MusicianAvatar name={t.full_name} size="md" />
                          <div>
                            <Link href={`/teachers/${t.slug}`} className="font-display font-bold text-[#29243A] hover:text-[#5030AD] flex items-center gap-1.5">
                              {t.full_name}
                              <CheckCircle size={15} weight="fill" className="text-[#42D6C3]" />
                            </Link>
                            <div className="text-xs text-[#786F8C] flex items-center gap-1 mt-0.5">
                              <Globe size={12} /> {t.country_code} · {t.experience_years}y exp
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleShortlist(t.user_id)}
                          title="Shortlist teacher"
                          className={`p-2 rounded-full border cursor-pointer transition ${
                            t.is_shortlisted ? "border-[#FF7185] bg-[#FFF0F2] text-[#C82A46]" : "border-[#EDE3D5] text-[#786F8C] hover:border-[#FF7185]"
                          }`}
                        >
                          <BookmarkSimple size={16} weight={t.is_shortlisted ? "fill" : "regular"} />
                        </button>
                      </div>

                      <p className="text-sm text-[#584F6E] line-clamp-2 leading-relaxed">{t.headline}</p>

                      <div className="flex flex-wrap gap-1.5">
                        {t.instruments.map((inst) => <ColorBadge key={inst} variant="purple" className="capitalize">{inst}</ColorBadge>)}
                        {t.genres.slice(0, 2).map((g) => <ColorBadge key={g} variant="coral">{g}</ColorBadge>)}
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <ColorBadge variant="yellow" className="font-mono">
                          <Star size={12} weight="fill" className="text-[#F59E0B]" />
                          {t.review_count > 0 ? `${t.avg_rating.toFixed(2)} (${t.review_count})` : "New"}
                        </ColorBadge>
                        <span className="font-mono uppercase text-[#786F8C] font-semibold">{t.languages.join(" / ")} · {t.teaching_format}</span>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#F4ECE1] space-y-3">
                      <div className="flex items-baseline justify-between">
                        <div>
                          <span className="text-xl font-display font-extrabold font-mono text-[#29243A]">
                            {displayPrice(t.hourly_rate_cents, t.currency)}
                          </span>
                          <span className="text-xs text-[#786F8C]"> / hr</span>
                        </div>
                        <span className="text-xs text-[#584F6E]">
                          Demo <strong className="font-mono text-[#5030AD]">{displayPrice(t.demo_price_cents, t.currency)}</strong>
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <Link href={`/teachers/${t.slug}`} className="flex-1 text-center py-2.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-xs font-bold shadow-sm shadow-[#7954E8]/25 transition">
                          {dict.marketplace.bookDemo}
                        </Link>
                        <button type="button" onClick={() => toggleCompare(t.user_id)} className={`px-3.5 py-2.5 rounded-full border text-xs font-bold cursor-pointer transition ${inCompare ? "border-[#29243A] bg-[#29243A] text-white" : "border-[#DFD5FF] text-[#5030AD] hover:bg-[#F2EDFF]"}`}>
                          {inCompare ? "Added" : dict.marketplace.compare}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-4 py-2 rounded-full border border-[#DFD5FF] bg-white text-xs font-bold disabled:opacity-40 cursor-pointer">
                  Previous
                </button>
                <span className="text-xs font-mono font-bold text-[#584F6E]">Page {page} of {totalPages}</span>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-4 py-2 rounded-full border border-[#DFD5FF] bg-white text-xs font-bold disabled:opacity-40 cursor-pointer">
                  Next
                </button>
              </div>
            )}
          </>
        )}

        {groupClasses.length > 0 && (
          <section className="space-y-4 pt-4">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-[#FF7185] text-white flex items-center justify-center shadow-sm">
                <Users size={20} weight="duotone" />
              </span>
              <h2 className="font-display text-2xl font-extrabold text-[#29243A]">Live group jam sessions</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {groupClasses.map((gc) => (
                <div key={gc.id} className="rounded-3xl bg-gradient-to-br from-white to-[#FFF7DA]/40 border border-[#EDE3D5] hover:border-[#42D6C3] shadow-card-soft p-5 flex flex-col justify-between gap-4 transition">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <ColorBadge variant="turquoise" className="uppercase">{gc.instrument} · {gc.skill_level}</ColorBadge>
                      <span className="text-[#786F8C] font-bold">{gc.enrolled_count}/{gc.max_students} seats</span>
                    </div>
                    <h3 className="font-display font-bold text-[#29243A] text-lg leading-snug">{gc.title}</h3>
                    <p className="text-xs text-[#584F6E]">Hosted by <strong>{gc.teacher_name}</strong></p>
                    <p className="text-xs font-mono text-[#786F8C]">{formatDateTimeInTz(gc.scheduled_start_utc, timezone)} ({timezone})</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-[#F4ECE1]">
                    <span className="font-mono font-extrabold text-lg text-[#29243A]">{displayPrice(gc.price_cents, gc.currency)}</span>
                    <button type="button" onClick={() => bookGroupClass(gc)} className="px-4 py-2 rounded-full bg-[#29243A] hover:bg-[#5030AD] text-white text-xs font-bold cursor-pointer transition">
                      Join jam
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {showCompare && (
        <div className="fixed inset-0 z-50 bg-[#29243A]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[85vh] overflow-auto p-6 space-y-5 shadow-music">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-extrabold text-[#29243A]">Compare teachers side by side</h2>
              <button type="button" onClick={() => setShowCompare(false)} className="p-2 rounded-full hover:bg-[#F2EDFF] cursor-pointer"><X size={20} /></button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#EDE3D5]">
                    <th className="text-left py-2 pr-4 text-xs uppercase text-[#786F8C]">Attribute</th>
                    {comparedTeachers.map((t) => <th key={t.user_id} className="text-left py-2 px-3 font-display font-bold text-[#29243A]">{t.full_name}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4ECE1]">
                  <tr><td className="py-2.5 pr-4 text-[#786F8C]">Hourly rate</td>{comparedTeachers.map((t) => <td key={t.user_id} className="py-2.5 px-3 font-mono font-bold">{displayPrice(t.hourly_rate_cents, t.currency)}</td>)}</tr>
                  <tr><td className="py-2.5 pr-4 text-[#786F8C]">Paid demo</td>{comparedTeachers.map((t) => <td key={t.user_id} className="py-2.5 px-3 font-mono">{displayPrice(t.demo_price_cents, t.currency)}</td>)}</tr>
                  <tr><td className="py-2.5 pr-4 text-[#786F8C]">Rating</td>{comparedTeachers.map((t) => <td key={t.user_id} className="py-2.5 px-3 font-mono">{t.review_count > 0 ? `${t.avg_rating.toFixed(2)} (${t.review_count})` : "New"}</td>)}</tr>
                  <tr><td className="py-2.5 pr-4 text-[#786F8C]">Experience</td>{comparedTeachers.map((t) => <td key={t.user_id} className="py-2.5 px-3">{t.experience_years} yrs</td>)}</tr>
                  <tr><td className="py-2.5 pr-4 text-[#786F8C]">Instruments</td>{comparedTeachers.map((t) => <td key={t.user_id} className="py-2.5 px-3 capitalize">{t.instruments.join(", ")}</td>)}</tr>
                  <tr><td className="py-2.5 pr-4 text-[#786F8C]">Languages</td>{comparedTeachers.map((t) => <td key={t.user_id} className="py-2.5 px-3 uppercase font-mono">{t.languages.join(", ")}</td>)}</tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}
