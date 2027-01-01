"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, ArrowRight, ArrowLeft } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ColorBadge } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { GENRE_CATALOG, INSTRUMENT_CATALOG, LANGUAGE_OPTIONS, TIMEZONE_OPTIONS } from "@/lib/config/brand";

export default function OnboardingPage() {
  const router = useRouter();
  const { user, refreshAuth, timezone: defaultTz, currency } = useApp();
  const [step, setStep] = useState(0);
  const [instruments, setInstruments] = useState<string[]>(["guitar"]);
  const [skillLevel, setSkillLevel] = useState<"beginner" | "intermediate" | "advanced">("beginner");
  const [genres, setGenres] = useState<string[]>(["Acoustic & Folk", "Pop"]);
  const [languages, setLanguages] = useState<string[]>(["en"]);
  const [goals, setGoals] = useState("");
  const [timings, setTimings] = useState("Weekday evenings");
  const [tz, setTz] = useState(defaultTz || "UTC");
  const [weeklyMins, setWeeklyMins] = useState(180);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const toggle = (list: string[], item: string, setter: (v: string[]) => void) =>
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const finish = async () => {
    setSaving(true);
    setError("");
    try {
      if (!user) { router.push("/auth/register"); return; }
      const res = await fetch("/api/student/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferredInstruments: instruments.length ? instruments : ["guitar"],
          skillLevel, preferredGenres: genres,
          preferredLanguages: languages.length ? languages : ["en"],
          learningGoals: goals || "Build strong fundamentals and play full songs.",
          preferredTimings: timings, timezone: tz, preferredCurrency: currency,
          weeklyPracticeGoalMins: weeklyMins,
        }),
      });
      if (!res.ok) { const d = await res.json(); setError(d.error || "Could not save profile"); return; }
      await refreshAuth();
      router.push(`/teachers?instrument=${encodeURIComponent(instruments[0] || "")}`);
    } finally {
      setSaving(false);
    }
  };

  const steps = ["Instrument", "Skill & Goals", "Genres & Language", "Schedule"];

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-10 pb-24 lg:pb-12">
        <div className="mb-6 flex items-center gap-2">
          {steps.map((s, idx) => (
            <div key={s} className="flex-1 flex flex-col gap-1.5">
              <div className={`h-2 rounded-full transition-colors ${idx <= step ? "bg-gradient-to-r from-[#7954E8] to-[#FF7185]" : "bg-[#EDE3D5]"}`} />
              <span className={`text-xs font-bold ${idx === step ? "text-[#5030AD]" : "text-[#786F8C]"}`}>{s}</span>
            </div>
          ))}
        </div>

        <div className="bg-white border border-[#EDE3D5] rounded-3xl p-7 shadow-music space-y-6">
          {!user && (
            <div className="rounded-2xl bg-[#FFF6D6] border border-[#FFE08A] p-3 text-xs font-medium text-[#805B00]">
              Sign in or register at the end to save your musical profile and unlock your 3-day trial.
            </div>
          )}

          {step === 0 && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-extrabold text-[#29243A]">What instrument excites you?</h1>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {INSTRUMENT_CATALOG.map((inst) => {
                  const active = instruments.includes(inst.id);
                  return (
                    <button key={inst.id} type="button" onClick={() => toggle(instruments, inst.id, setInstruments)} className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${active ? "bg-[#F2EDFF] border-[#7954E8] text-[#29243A]" : "border-[#EDE3D5] hover:border-[#DFD5FF]"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-sm">{inst.name}</span>
                        {active && <CheckCircle size={17} weight="fill" className="text-[#7954E8]" />}
                      </div>
                      <ColorBadge variant={inst.support === "full" ? "turquoise" : "neutral"} className="mt-2 text-[10px] capitalize">
                        Sync: {inst.support}
                      </ColorBadge>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-extrabold text-[#29243A]">Where are you on your journey?</h1>
              <div className="grid grid-cols-3 gap-3">
                {(["beginner", "intermediate", "advanced"] as const).map((lvl) => (
                  <button key={lvl} type="button" onClick={() => setSkillLevel(lvl)} className={`py-3.5 px-3 rounded-2xl border-2 text-sm font-bold capitalize cursor-pointer ${skillLevel === lvl ? "bg-[#F2EDFF] border-[#7954E8] text-[#5030AD]" : "border-[#EDE3D5] text-[#584F6E]"}`}>
                    {lvl}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ob-goals" className="block text-sm font-bold text-[#29243A]">Personal learning goals</label>
                <textarea id="ob-goals" rows={4} value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="e.g., Play acoustic pop songs, master jazz voicings..." className="w-full rounded-2xl border border-[#DFD5FF] px-4 py-3 text-sm" />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-extrabold text-[#29243A]">Your sound & language</h1>
              <div className="flex flex-wrap gap-2">
                {GENRE_CATALOG.map((g) => (
                  <button key={g} type="button" onClick={() => toggle(genres, g, setGenres)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${genres.includes(g) ? "bg-[#FF7185] text-white border-[#FF7185]" : "bg-white text-[#584F6E] border-[#EDE3D5]"}`}>{g}</button>
                ))}
              </div>
              <div className="pt-2">
                <div className="text-sm font-bold text-[#29243A] mb-2">Teaching language</div>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGE_OPTIONS.map((l) => (
                    <button key={l.code} type="button" onClick={() => toggle(languages, l.code, setLanguages)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${languages.includes(l.code) ? "bg-[#7954E8] text-white border-[#7954E8]" : "bg-white text-[#584F6E] border-[#EDE3D5]"}`}>{l.name}</button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-extrabold text-[#29243A]">Timing & practice rhythm</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1"><label htmlFor="ob-time" className="block text-sm font-bold text-[#29243A]">Preferred timing</label><input id="ob-time" value={timings} onChange={(e) => setTimings(e.target.value)} className="w-full rounded-2xl border border-[#DFD5FF] px-3.5 py-2.5 text-sm" /></div>
                <div className="space-y-1"><label htmlFor="ob-tz" className="block text-sm font-bold text-[#29243A]">Timezone</label><select id="ob-tz" value={tz} onChange={(e) => setTz(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white font-mono">{TIMEZONE_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
              </div>
              <div className="space-y-2">
                <label htmlFor="ob-goal-mins" className="block text-sm font-bold text-[#29243A]">Weekly goal: <span className="font-mono text-[#7954E8]">{weeklyMins} mins</span></label>
                <input id="ob-goal-mins" type="range" min={60} max={600} step={30} value={weeklyMins} onChange={(e) => setWeeklyMins(Number(e.target.value))} className="w-full accent-[#7954E8]" />
              </div>
            </div>
          )}

          {error && <p className="text-sm text-[#C82A46] font-semibold">{error}</p>}

          <div className="flex items-center justify-between pt-4 border-t border-[#F4ECE1]">
            <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold text-[#584F6E] disabled:opacity-40 cursor-pointer"><ArrowLeft size={16} /> Back</button>
            {step < steps.length - 1 ? (
              <button type="button" onClick={() => setStep(step + 1)} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold cursor-pointer">Next <ArrowRight size={16} /></button>
            ) : (
              <button type="button" disabled={saving} onClick={finish} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-sm font-bold cursor-pointer">
                {saving ? "Saving…" : "Find my teachers"} <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
