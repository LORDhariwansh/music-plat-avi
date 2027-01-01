"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WarningCircle } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ColorBadge, FloatingMusicNotes } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { COUNTRY_CATALOG, TIMEZONE_OPTIONS } from "@/lib/config/brand";

export default function RegisterPage() {
  const router = useRouter();
  const { refreshAuth } = useApp();
  const [role, setRole] = useState<"student" | "teacher_applicant">("student");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phoneE164, setPhoneE164] = useState("");
  const [countryCode, setCountryCode] = useState("US");
  const [timezone, setTimezone] = useState("America/New_York");
  const [currency, setCurrency] = useState("USD");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onCountryChange = (cc: string) => {
    setCountryCode(cc);
    const match = COUNTRY_CATALOG.find((c) => c.code === cc);
    if (match) { setCurrency(match.defaultCurrency); setTimezone(match.defaultTz); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName, email, password, role,
          phoneE164: phoneE164.trim() || undefined,
          countryCode, timezone, preferredCurrency: currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Registration failed"); return; }
      await refreshAuth();
      router.push(role === "teacher_applicant" ? "/apply-teacher" : "/onboarding");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col relative overflow-hidden">
      <FloatingMusicNotes />
      <SiteHeader />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-10 pb-24 lg:pb-12 relative">
        <div className="bg-white border border-[#EDE3D5] rounded-3xl p-7 shadow-music">
          <ColorBadge variant="turquoise">3-day trial · 1 free demo</ColorBadge>
          <h1 className="font-display text-3xl font-extrabold text-[#29243A] mt-3">Join the music community</h1>
          <p className="text-sm text-[#584F6E] mt-1">Students start instantly. Educators go through a friendly live audition review.</p>

          <div className="grid grid-cols-2 gap-1.5 mt-5 p-1 bg-[#F2EDFF] rounded-full">
            <button type="button" onClick={() => setRole("student")} className={`py-2.5 rounded-full text-sm font-bold transition cursor-pointer ${role === "student" ? "bg-[#7954E8] text-white shadow-xs" : "text-[#5030AD]"}`}>
              I want to learn
            </button>
            <button type="button" onClick={() => setRole("teacher_applicant")} className={`py-2.5 rounded-full text-sm font-bold transition cursor-pointer ${role === "teacher_applicant" ? "bg-[#7954E8] text-white shadow-xs" : "text-[#5030AD]"}`}>
              Apply to teach
            </button>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#FFC8D0] bg-[#FFF0F2] px-3.5 py-2.5 text-sm text-[#C82A46]">
              <WarningCircle size={18} className="shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1"><label htmlFor="reg-name" className="block text-sm font-bold text-[#29243A]">Full name</label><input id="reg-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-2xl border border-[#DFD5FF] px-4 py-2.5 text-sm" /></div>
            <div className="space-y-1"><label htmlFor="reg-email" className="block text-sm font-bold text-[#29243A]">Email address</label><input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-2xl border border-[#DFD5FF] px-4 py-2.5 text-sm" /></div>
            <div className="space-y-1"><label htmlFor="reg-pw" className="block text-sm font-bold text-[#29243A]">Password (min 8 chars)</label><input id="reg-pw" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-2xl border border-[#DFD5FF] px-4 py-2.5 text-sm" /></div>
            <div className="space-y-1"><label htmlFor="reg-phone" className="block text-sm font-bold text-[#29243A]">Phone (optional E.164)</label><input id="reg-phone" value={phoneE164} onChange={(e) => setPhoneE164(e.target.value)} placeholder="+14155550123" className="w-full rounded-2xl border border-[#EDE3D5] px-4 py-2.5 text-sm font-mono" /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1"><label htmlFor="reg-country" className="block text-sm font-bold text-[#29243A]">Country</label><select id="reg-country" value={countryCode} onChange={(e) => onCountryChange(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white">{COUNTRY_CATALOG.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></div>
              <div className="space-y-1"><label htmlFor="reg-tz" className="block text-sm font-bold text-[#29243A]">Timezone</label><select id="reg-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full rounded-2xl border border-[#EDE3D5] px-3 py-2.5 text-sm bg-white font-mono">{TIMEZONE_OPTIONS.map((tz) => <option key={tz} value={tz}>{tz}</option>)}</select></div>
            </div>
            <button type="submit" disabled={loading} className="w-full py-3 rounded-full bg-[#7954E8] hover:bg-[#5030AD] disabled:opacity-60 text-white font-bold text-sm shadow-md shadow-[#7954E8]/30 cursor-pointer">
              {loading ? "Creating account…" : role === "teacher_applicant" ? "Continue to application" : "Create student account"}
            </button>
          </form>

          <p className="mt-5 text-sm text-[#584F6E] text-center">Already registered? <Link href="/auth/login" className="font-bold text-[#7954E8] hover:underline">Sign in</Link></p>
        </div>
      </main>
    </div>
  );
}
