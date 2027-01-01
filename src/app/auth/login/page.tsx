"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, ShieldCheck, WarningCircle } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ColorBadge, FloatingMusicNotes } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { sanitizeNextPath } from "@/lib/config/navigation";

export default function LoginPage() {
  const router = useRouter();
  const { refreshAuth, config } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
      if (!res.ok) {
        setError(data.error || "Invalid email or password");
        return;
      }
      await refreshAuth();
      const sp = new URLSearchParams(window.location.search);
      const target = sanitizeNextPath(sp.get("next"), data.user.role);
      router.push(target);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col relative overflow-hidden">
      <FloatingMusicNotes />
      <SiteHeader />
      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-12 pb-24 lg:pb-12 relative">
        <div className="bg-white border border-[#EDE3D5] rounded-3xl p-8 shadow-music">
          <ColorBadge variant="purple">Welcome back</ColorBadge>
          <h1 className="font-display text-3xl font-extrabold text-[#29243A] mt-3">Sign in</h1>
          <p className="text-sm text-[#584F6E] mt-1">
            Sign in with your verified account to open your role-specific studio, practice hub, or operations console.
          </p>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#FFC8D0] bg-[#FFF0F2] px-3.5 py-2.5 text-sm text-[#C82A46]">
              <WarningCircle size={18} className="shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-sm font-bold text-[#29243A]">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-2xl border border-[#DFD5FF] bg-[#FFF9F1]/40 px-4 py-2.5 text-sm focus:border-[#7954E8] focus:bg-white focus:outline-none"
                placeholder="you@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="login-pw" className="block text-sm font-bold text-[#29243A]">
                Password
              </label>
              <input
                id="login-pw"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-[#DFD5FF] bg-[#FFF9F1]/40 px-4 py-2.5 text-sm focus:border-[#7954E8] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-[#7954E8] hover:bg-[#5030AD] disabled:opacity-60 text-white font-bold text-sm shadow-md shadow-[#7954E8]/30 transition cursor-pointer"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-[#F4ECE1] space-y-2.5">
            <div className="flex items-start gap-2 rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] px-3.5 py-2.5 text-xs text-[#0E6E63]">
              <ShieldCheck size={16} className="shrink-0 mt-0.5" weight="fill" />
              <span>
                Role-based redirects route students, teachers, and admins to separate secured dashboards automatically.
              </span>
            </div>
            <div className="flex items-start gap-2 rounded-2xl bg-[#EBF6FF] border border-[#C4E4FD] px-3.5 py-2.5 text-xs text-[#175B96]">
              <Info size={16} className="shrink-0 mt-0.5" />
              <span>
                Google OAuth:{" "}
                <strong>
                  {config?.integrations.googleOAuthConfigured
                    ? "Configured"
                    : "Adapter ready — add GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET"}
                </strong>
              </span>
            </div>
          </div>

          <p className="mt-5 text-sm text-[#584F6E] text-center">
            New here?{" "}
            <Link href="/auth/register" className="font-bold text-[#7954E8] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
