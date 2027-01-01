"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, ShieldCheck, WarningCircle } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ColorBadge, FloatingMusicNotes, MusicianAvatar } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";

const DEMO_ACCOUNTS = [
  { email: "maya@example.com", label: "Student · Free Demo Eligible", name: "Maya Alvarez", role: "student" },
  { email: "kenji@example.com", label: "Student · Trial Exhausted", name: "Kenji Takahashi", role: "student" },
  { email: "marcus.cole@tunebridge.io", label: "Teacher · Guitar", name: "Marcus Cole", role: "teacher" },
  { email: "elena.rossi@tunebridge.io", label: "Teacher · Piano", name: "Elena Rossi", role: "teacher" },
  { email: "lukas.berger@example.com", label: "Teacher Applicant", name: "Lukas Berger", role: "teacher_applicant" },
  { email: "admin@tunebridge.io", label: "Administrator", name: "Hannah Lindholm", role: "admin" },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshAuth, config } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [devEnabled, setDevEnabled] = useState(false);

  useEffect(() => {
    setDevEnabled(Boolean(config?.integrations?.devDemoAccountsEnabled));
  }, [config]);

  const routeByRole = (role: string) => {
    if (role === "admin") router.push("/admin");
    else if (role === "teacher") router.push("/teacher");
    else if (role === "teacher_applicant") router.push("/apply-teacher");
    else router.push("/student");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Sign in failed"); return; }
      await refreshAuth();
      routeByRole(data.user.role);
    } finally {
      setLoading(false);
    }
  };

  const handleDevDemo = async (demoEmail: string) => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Demo login failed"); return; }
      await refreshAuth();
      routeByRole(data.user.role);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col relative overflow-hidden">
      <FloatingMusicNotes />
      <SiteHeader />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-12 pb-24 lg:pb-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-start relative">
        <div className="md:col-span-7 bg-white border border-[#EDE3D5] rounded-3xl p-7 shadow-music">
          <ColorBadge variant="purple">Welcome back</ColorBadge>
          <h1 className="font-display text-3xl font-extrabold text-[#29243A] mt-3">Sign in</h1>
          <p className="text-sm text-[#584F6E] mt-1">Jump back into live studios, practice journals, or teaching tools.</p>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#FFC8D0] bg-[#FFF0F2] px-3.5 py-2.5 text-sm text-[#C82A46]">
              <WarningCircle size={18} className="shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-sm font-bold text-[#29243A]">Email address</label>
              <input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-2xl border border-[#DFD5FF] bg-[#FFF9F1]/40 px-4 py-2.5 text-sm focus:border-[#7954E8] focus:bg-white focus:outline-none" placeholder="you@example.com" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="login-pw" className="block text-sm font-bold text-[#29243A]">Password</label>
              <input id="login-pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-2xl border border-[#DFD5FF] bg-[#FFF9F1]/40 px-4 py-2.5 text-sm focus:border-[#7954E8] focus:bg-white focus:outline-none" />
            </div>
            <button type="submit" disabled={loading} className="w-full py-3 rounded-full bg-[#7954E8] hover:bg-[#5030AD] disabled:opacity-60 text-white font-bold text-sm shadow-md shadow-[#7954E8]/30 transition cursor-pointer">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-[#F4ECE1]">
            <div className="flex items-start gap-2 rounded-2xl bg-[#EBF6FF] border border-[#C4E4FD] px-3.5 py-2.5 text-xs text-[#175B96]">
              <Info size={16} className="shrink-0 mt-0.5" />
              <span>Google OAuth: <strong>{config?.integrations.googleOAuthConfigured ? "Configured" : "Adapter ready — add GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.local"}</strong></span>
            </div>
          </div>

          <p className="mt-5 text-sm text-[#584F6E] text-center">
            New here? <Link href="/auth/register" className="font-bold text-[#7954E8] hover:underline">Create an account</Link>
          </p>
        </div>

        <div className="md:col-span-5">
          {devEnabled && (
            <div className="rounded-3xl border border-[#FFE08A] bg-[#FFF7DA]/80 p-5 space-y-3 shadow-card-soft">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#805B00]">
                <ShieldCheck size={16} weight="fill" /> Development Demo Accounts
              </div>
              <p className="text-xs text-[#805B00] leading-relaxed">
                Password: <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded font-bold">TuneBridge2026!</code>
              </p>
              <div className="space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDevDemo(acc.email)}
                    className="w-full text-left rounded-2xl bg-white border border-[#FFE08A] hover:border-[#7954E8] px-3 py-2.5 transition flex items-center gap-3 cursor-pointer"
                  >
                    <MusicianAvatar name={acc.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#29243A] truncate">{acc.name}</div>
                      <div className="text-[11px] text-[#786F8C] truncate">{acc.label}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
