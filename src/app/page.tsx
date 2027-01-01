import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle,
  Metronome,
  Globe,
  Guitar,
  Microphone,
  MusicNotes,
  Notebook,
  PianoKeys,
  ShieldCheck,
  Sparkle,
  Star,
  VideoCamera,
  Waveform,
} from "@phosphor-icons/react/dist/ssr";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { HeroChordDemo } from "@/components/home/HeroChordDemo";
import { AudioWaveform, ColorBadge, FloatingMusicNotes, MusicianAvatar } from "@/components/ui/MusicUI";
import { getDb } from "@/lib/db/client";
import { formatMoney, safeJsonParse } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CATEGORIES = [
  { id: "guitar", label: "Guitar", sub: "Chords & fingerstyle", bg: "bg-[#FFF0F2] border-[#FFD0D8] hover:border-[#FF7185]", iconBg: "bg-[#FF7185] text-white", icon: Guitar },
  { id: "piano", label: "Piano", sub: "MIDI-synced keys", bg: "bg-[#F2EDFF] border-[#DFD5FF] hover:border-[#7954E8]", iconBg: "bg-[#7954E8] text-white", icon: PianoKeys },
  { id: "violin", label: "Violin", sub: "Bow & intonation", bg: "bg-[#FFF7DA] border-[#FFE396] hover:border-[#F5B400]", iconBg: "bg-[#FFD45C] text-[#29243A]", icon: MusicNotes },
  { id: "vocals", label: "Vocals", sub: "Tone & breath", bg: "bg-[#E6FBF8] border-[#B2EDE5] hover:border-[#42D6C3]", iconBg: "bg-[#42D6C3] text-[#142F2C]", icon: Microphone },
  { id: "drums", label: "Drums", sub: "Groove & tempo", bg: "bg-[#EBF6FF] border-[#C4E4FD] hover:border-[#65B8F5]", iconBg: "bg-[#65B8F5] text-white", icon: Metronome },
  { id: "ukulele", label: "Ukulele", sub: "Fun strumming", bg: "bg-[#F2EDFF] border-[#DFD5FF] hover:border-[#7954E8]", iconBg: "bg-[#5030AD] text-white", icon: Waveform },
];

export default function HomePage() {
  const db = getDb();
  const featuredTeachers = (
    db
      .prepare(`
        SELECT tp.user_id, tp.slug, u.full_name, tp.headline, tp.country_code,
               tp.instruments, tp.genres, tp.languages, tp.experience_years,
               tp.hourly_rate_cents, tp.demo_price_cents, tp.currency,
               tp.avg_rating, tp.review_count
        FROM teacher_profiles tp
        JOIN users u ON u.id = tp.user_id
        WHERE tp.is_published = 1 AND tp.is_verified = 1
        ORDER BY tp.avg_rating DESC
        LIMIT 3
      `)
      .all() as Record<string, unknown>[]
  ).map((t): Record<string, unknown> => ({
    ...t,
    instruments: safeJsonParse<string[]>(String(t.instruments), []),
    genres: safeJsonParse<string[]>(String(t.genres), []),
    languages: safeJsonParse<string[]>(String(t.languages), []),
  }));

  const stats = {
    teachers: (db.prepare("SELECT COUNT(*) as c FROM teacher_profiles WHERE is_published = 1").get() as { c: number }).c,
    languages: (db.prepare("SELECT COUNT(*) as c FROM languages").get() as { c: number }).c,
    currencies: (db.prepare("SELECT COUNT(*) as c FROM currencies WHERE is_active = 1").get() as { c: number }).c,
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F1]">
      <SiteHeader />

      <main className="flex-1">
        {/* Joyful Split Hero */}
        <section className="relative overflow-hidden">
          <FloatingMusicNotes />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-14 lg:pb-16 relative">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#DFD5FF] text-[#5030AD] text-xs font-bold shadow-2xs">
                  <Sparkle size={14} weight="fill" className="text-[#FF7185]" />
                  Global Live Visual Music Learning
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[58px] font-extrabold tracking-tight leading-[1.06] text-[#29243A]">
                  Play music{" "}
                  <span className="bg-gradient-to-r from-[#7954E8] via-[#FF7185] to-[#F59E0B] bg-clip-text text-transparent">
                    you can see
                  </span>{" "}
                  in real time.
                </h1>

                <p className="text-base md:text-lg text-[#584F6E] leading-relaxed max-w-xl">
                  Learn from auditioned teachers worldwide in joyful live studios with instant chord visuals, MIDI sync, and personal practice journals.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/teachers"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white font-bold text-sm shadow-lg shadow-[#7954E8]/30 active:scale-[0.97] transition whitespace-nowrap"
                  >
                    Find a teacher
                    <ArrowRight size={16} weight="bold" />
                  </Link>
                  <Link
                    href="/apply-teacher"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border-2 border-[#DFD5FF] bg-white hover:bg-[#F2EDFF] text-[#5030AD] font-bold text-sm transition whitespace-nowrap"
                  >
                    Apply to teach
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <HeroChordDemo />
              </div>
            </div>
          </div>
        </section>

        {/* Colorful Trust Band */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-8">
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft px-6 py-6 grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#E6FBF8] text-[#0E6E63] flex items-center justify-center shrink-0">
                <ShieldCheck size={22} weight="duotone" />
              </span>
              <div>
                <div className="font-display text-xl font-extrabold text-[#29243A]">100%</div>
                <div className="text-xs text-[#786F8C]">Auditioned teachers</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#FFF6D6] text-[#8C6500] flex items-center justify-center shrink-0">
                <Sparkle size={22} weight="duotone" />
              </span>
              <div>
                <div className="font-display text-xl font-extrabold text-[#29243A]">3 days</div>
                <div className="text-xs text-[#786F8C]">Trial · 1 free demo</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#F2EDFF] text-[#5030AD] flex items-center justify-center shrink-0">
                <Globe size={22} weight="duotone" />
              </span>
              <div>
                <div className="font-display text-xl font-extrabold text-[#29243A]">{stats.currencies}</div>
                <div className="text-xs text-[#786F8C]">Global currencies</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#FFF0F2] text-[#C82A46] flex items-center justify-center shrink-0">
                <MusicNotes size={22} weight="duotone" />
              </span>
              <div>
                <div className="font-display text-xl font-extrabold text-[#29243A]">{stats.languages}+</div>
                <div className="text-xs text-[#786F8C]">Teaching languages</div>
              </div>
            </div>
          </div>
        </section>

        {/* Explore Instruments Category Grid */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
            <div>
              <h2 className="font-display text-3xl font-extrabold text-[#29243A]">
                Pick your instrument
              </h2>
              <p className="text-sm text-[#584F6E] mt-1">
                Jump straight into live lessons tailored to the sound you love.
              </p>
            </div>
            <AudioWaveform bars={10} colorClass="bg-[#FF7185]" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <Link
                  key={cat.id}
                  href={`/teachers?instrument=${cat.id}`}
                  className={`group rounded-3xl border p-5 transition-all duration-200 hover:-translate-y-1 shadow-card-soft flex flex-col gap-3 ${cat.bg}`}
                >
                  <span className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-transform group-hover:rotate-6 ${cat.iconBg}`}>
                    <Icon size={22} weight="duotone" />
                  </span>
                  <div>
                    <div className="font-display font-bold text-[#29243A]">{cat.label}</div>
                    <div className="text-[11px] text-[#584F6E]">{cat.sub}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Expressive Bento Showcase */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 rounded-3xl bg-gradient-to-br from-[#F2EDFF] via-white to-[#EBF6FF] border border-[#DFD5FF] p-8 shadow-card-soft flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <span className="inline-flex w-12 h-12 rounded-2xl bg-[#7954E8] text-white items-center justify-center shadow-md shadow-[#7954E8]/25">
                  <Guitar size={24} weight="duotone" />
                </span>
                <h3 className="font-display text-2xl font-extrabold text-[#29243A]">
                  Hybrid MIDI, Acoustic AI & Teacher Lock
                </h3>
                <p className="text-sm text-[#584F6E] leading-relaxed max-w-lg">
                  Plug in a MIDI keyboard for crisp 98% chord accuracy, detect acoustic instruments safely with a confidence gate, or let your teacher tap chords live so every finger position clicks instantly.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ColorBadge variant="purple">Web MIDI API</ColorBadge>
                <ColorBadge variant="turquoise">Guitar · Piano · Ukulele · Bass</ColorBadge>
                <ColorBadge variant="yellow">Confidence-gated AI</ColorBadge>
              </div>
            </div>

            <div className="md:col-span-5 rounded-3xl bg-gradient-to-br from-[#1D1733] via-[#2A1F4F] to-[#171226] text-[#FAF7FF] border border-[#3E316A] p-8 shadow-music flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <span className="inline-flex w-12 h-12 rounded-2xl bg-[#FF7185] text-white items-center justify-center shadow-md shadow-[#FF7185]/30">
                  <VideoCamera size={24} weight="duotone" />
                </span>
                <h3 className="font-display text-2xl font-extrabold">Your Virtual Music Studio</h3>
                <p className="text-sm text-[#C8BFDF] leading-relaxed">
                  Private 1:1 coaching and joyful group workshops complete with metronome, chromatic tuner, shared notation whiteboard, hand raising, and screen share.
                </p>
              </div>
              <Link
                href="/teachers"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#42D6C3] hover:bg-[#34C4B2] text-[#142F2C] font-bold text-sm w-fit transition"
              >
                Explore Verified Teachers
                <ArrowRight size={15} weight="bold" />
              </Link>
            </div>

            <div className="md:col-span-5 rounded-3xl bg-gradient-to-br from-[#FFF6D6] to-white border border-[#FFE08A] p-8 shadow-card-soft space-y-3">
              <span className="inline-flex w-12 h-12 rounded-2xl bg-[#FFD45C] text-[#29243A] items-center justify-center">
                <Notebook size={24} weight="duotone" />
              </span>
              <h3 className="font-display text-xl font-extrabold text-[#29243A]">
                Practice Journal After Every Class
              </h3>
              <p className="text-sm text-[#584F6E] leading-relaxed">
                Receive chord diagrams from your real lesson, interactive flashcards, theory quizzes, and a check-off practice plan reviewed by your teacher before sharing.
              </p>
            </div>

            <div className="md:col-span-7 rounded-3xl bg-gradient-to-br from-[#E6FBF8] via-white to-[#FFF0F2] border border-[#B2EDE5] p-8 shadow-card-soft space-y-4">
              <span className="inline-flex w-12 h-12 rounded-2xl bg-[#42D6C3] text-[#142F2C] items-center justify-center">
                <ShieldCheck size={24} weight="duotone" />
              </span>
              <h3 className="font-display text-xl font-extrabold text-[#29243A]">
                Joyful Learning, Serious Trust
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#584F6E]">
                <div className="flex items-start gap-2">
                  <CheckCircle size={18} className="text-[#0F9D8C] shrink-0 mt-0.5" weight="fill" />
                  <span>6-criterion live audition before teacher listing</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle size={18} className="text-[#0F9D8C] shrink-0 mt-0.5" weight="fill" />
                  <span>Server-verified free demo eligibility & anti-abuse</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle size={18} className="text-[#0F9D8C] shrink-0 mt-0.5" weight="fill" />
                  <span>Signed webhooks & transparent commission splits</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle size={18} className="text-[#0F9D8C] shrink-0 mt-0.5" weight="fill" />
                  <span>Automatic timezone conversion & recording consent</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Featured Verified Teachers */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-3xl font-extrabold text-[#29243A]">
                Meet our verified musicians
              </h2>
              <p className="text-sm text-[#584F6E] mt-1">
                {stats.teachers} auditioned educators teaching live across timezones.
              </p>
            </div>
            <Link
              href="/teachers"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#DFD5FF] text-sm font-bold text-[#5030AD] hover:bg-[#F2EDFF] whitespace-nowrap"
            >
              Explore all teachers
              <ArrowRight size={15} />
            </Link>
          </div>

          {featuredTeachers.length === 0 ? (
            <div className="rounded-3xl bg-white border-2 border-dashed border-[#DFD5FF] p-10 text-center space-y-3">
              <div className="text-3xl">🎶</div>
              <h3 className="font-display text-xl font-extrabold text-[#29243A]">Verified educators are onboarding now</h3>
              <p className="text-sm text-[#584F6E] max-w-md mx-auto">Only auditioned and approved instructors appear in the marketplace.</p>
              <Link href="/apply-teacher" className="inline-block px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold">
                Apply to teach
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredTeachers.map((t) => {
              const name = String(t.full_name);
              return (
                <Link
                  key={String(t.user_id)}
                  href={`/teachers/${String(t.slug)}`}
                  className="group rounded-3xl bg-white border border-[#EDE3D5] hover:border-[#7954E8] shadow-card-soft hover:shadow-music-hover hover:-translate-y-1 transition-all p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <MusicianAvatar name={name} size="md" />
                        <div>
                          <div className="font-display font-bold text-[#29243A] group-hover:text-[#5030AD] transition flex items-center gap-1.5">
                            {name}
                            <CheckCircle size={15} weight="fill" className="text-[#42D6C3]" />
                          </div>
                          <div className="text-xs text-[#786F8C] flex items-center gap-1 mt-0.5">
                            <Globe size={12} /> {String(t.country_code)} · {String(t.experience_years)} yrs exp
                          </div>
                        </div>
                      </div>
                      <ColorBadge variant="yellow" className="font-mono">
                        <Star size={12} weight="fill" className="text-[#F59E0B]" />
                        {Number(t.review_count) > 0 ? Number(t.avg_rating).toFixed(2) : "New"}
                      </ColorBadge>
                    </div>

                    <p className="text-sm text-[#584F6E] line-clamp-2 leading-relaxed">
                      {String(t.headline)}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {(t.instruments as string[]).map((inst) => (
                        <ColorBadge key={inst} variant="purple" className="capitalize">{inst}</ColorBadge>
                      ))}
                      {(t.languages as string[]).slice(0, 2).map((l) => (
                        <ColorBadge key={l} variant="sky" className="font-mono uppercase">{l}</ColorBadge>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#F4ECE1] flex items-center justify-between text-sm">
                    <div>
                      <span className="font-mono font-extrabold text-[#29243A]">
                        {formatMoney(Number(t.hourly_rate_cents), String(t.currency))}
                      </span>
                      <span className="text-xs text-[#786F8C]"> / hr</span>
                    </div>
                    <span className="text-xs font-bold text-[#7954E8]">
                      Demo {formatMoney(Number(t.demo_price_cents), String(t.currency))} →
                    </span>
                  </div>
                </Link>
              );
            })}
            </div>
          )}
        </section>

        {/* Three-Role Banner */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-4">
          <div className="rounded-3xl bg-gradient-to-r from-[#5030AD] via-[#7954E8] to-[#FF7185] p-8 md:p-10 text-white shadow-music grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-mono font-bold uppercase">01 · Learners</span>
              <h3 className="font-display text-xl font-bold">Start your musical streak</h3>
              <p className="text-sm text-white/85 leading-relaxed">
                Pick an instrument, compare vetted educators, track chords learned, and submit practice clips for feedback.
              </p>
              <Link href="/onboarding" className="inline-block text-sm font-bold text-[#FFD45C] hover:underline pt-1">
                Start onboarding →
              </Link>
            </div>
            <div className="space-y-2.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-mono font-bold uppercase">02 · Educators</span>
              <h3 className="font-display text-xl font-bold">Teach in a pro studio</h3>
              <p className="text-sm text-white/85 leading-relaxed">
                Apply with your audition video, set your pricing and group workshop seats, and track transparent payouts.
              </p>
              <Link href="/apply-teacher" className="inline-block text-sm font-bold text-[#FFD45C] hover:underline pt-1">
                Apply to teach →
              </Link>
            </div>
            <div className="space-y-2.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-mono font-bold uppercase">03 · Community Ops</span>
              <h3 className="font-display text-xl font-bold">Built for global scale</h3>
              <p className="text-sm text-white/85 leading-relaxed">
                Audition rubric scoring, multi-currency tax configs, coupon management, disputes, and full audit trails.
              </p>
              <Link href="/admin/dashboard" className="inline-block text-sm font-bold text-[#FFD45C] hover:underline pt-1">
                Admin console →
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
