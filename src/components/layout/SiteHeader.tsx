"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Globe,
  List,
  SignOut,
  X,
} from "@phosphor-icons/react";
import { useApp } from "@/components/providers/AppProviders";
import { BRAND_CONFIG } from "@/lib/config/brand";
import { getDashboardHref, getHeaderNavForRole } from "@/lib/config/navigation";
import { UI_LOCALES, type SupportedLocale } from "@/lib/i18n";

export function BrandMark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none group">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
      >
        <defs>
          <linearGradient id={dark ? "tbGradDark" : "tbGradLight"} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7954E8" />
            <stop offset="100%" stopColor={dark ? "#42D6C3" : "#FF7185"} />
          </linearGradient>
        </defs>
        <rect
          width="32"
          height="32"
          rx="10"
          fill={`url(#${dark ? "tbGradDark" : "tbGradLight"})`}
        />
        <path
          d="M7 20.5C10.5 20.5 11.8 10.5 16 10.5C20.2 10.5 21.5 20.5 25 20.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="16" cy="10.5" r="2.6" fill="#FFD45C" />
        <line
          x1="8.5"
          y1="23.5"
          x2="23.5"
          y2="23.5"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.72"
        />
      </svg>
      <span
        className={`font-display font-extrabold tracking-tight text-[19px] ${
          dark ? "text-[#FAF7FF]" : "text-[#29243A]"
        }`}
      >
        {BRAND_CONFIG.name}
      </span>
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const {
    user,
    loadingAuth,
    unreadNotifications,
    locale,
    dict,
    currency,
    config,
    setLocale,
    setCurrency,
    logout,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardHref = getDashboardHref(user?.role);
  // Wait for auth resolution before rendering role-specific nav links so teachers never flash student links
  const navItems = loadingAuth ? [] : getHeaderNavForRole(user?.role);

  const activeCurrencies = config?.currencies || [
    { code: "USD", symbol: "$", fx_rate_to_usd: 1 },
    { code: "EUR", symbol: "€", fx_rate_to_usd: 0.92 },
    { code: "GBP", symbol: "£", fx_rate_to_usd: 0.79 },
    { code: "JPY", symbol: "¥", fx_rate_to_usd: 154 },
    { code: "INR", symbol: "₹", fx_rate_to_usd: 84.2 },
  ];

  const isNavActive = (href: string) => {
    const base = href.split("?")[0];
    if (base === "/") return pathname === "/";
    if (href.includes("?tab=")) return false;
    return pathname === base || pathname?.startsWith(`${base}/`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#EDE3D5] bg-[#FFF9F1]/92 backdrop-blur-md">
      <div className="h-[70px] max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-5 min-w-0">
          <Link href={user ? dashboardHref : "/"} className="shrink-0">
            <BrandMark />
          </Link>
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary role navigation">
            {navItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className={`px-3 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${
                  isNavActive(item.href)
                    ? "bg-[#F2EDFF] text-[#5030AD]"
                    : "text-[#584F6E] hover:text-[#29243A] hover:bg-[#FFF3E4]"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 border border-[#EDE3D5] rounded-full px-3 py-1.5 bg-white shadow-2xs">
            <Globe size={15} className="text-[#7954E8]" weight="duotone" />
            <label htmlFor="hdr-locale" className="sr-only">Language</label>
            <select
              id="hdr-locale"
              value={locale}
              onChange={(e) => setLocale(e.target.value as SupportedLocale)}
              className="bg-transparent text-xs font-bold text-[#29243A] focus:outline-none cursor-pointer"
            >
              {UI_LOCALES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
            <span className="text-[#DFD5FF]">|</span>
            <label htmlFor="hdr-currency" className="sr-only">Currency</label>
            <select
              id="hdr-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="bg-transparent text-xs font-bold text-[#29243A] font-mono focus:outline-none cursor-pointer"
            >
              {activeCurrencies.map((c) => (
                <option key={c.code} value={c.code}>{c.code}</option>
              ))}
            </select>
          </div>

          {!loadingAuth && user ? (
            <div className="flex items-center gap-2">
              <Link
                href={dashboardHref}
                className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-[#5030AD] bg-[#F2EDFF] hover:bg-[#E7DDFF] transition whitespace-nowrap capitalize"
              >
                <Bell size={15} weight="duotone" />
                <span>{user.role.replace("_", " ")}</span>
                {unreadNotifications > 0 && (
                  <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-extrabold rounded-full bg-[#FF7185] text-white">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[#584F6E] hover:text-[#29243A] hover:bg-[#FFF3E4] transition cursor-pointer"
                title={dict.nav.signOut}
                aria-label={dict.nav.signOut}
              >
                <SignOut size={17} />
              </button>
            </div>
          ) : !loadingAuth ? (
            <div className="flex items-center gap-2">
              <Link
                href="/auth/login"
                className="px-4 py-2 rounded-full text-sm font-bold text-[#29243A] hover:bg-[#FFF3E4] transition whitespace-nowrap"
              >
                {dict.nav.signIn}
              </Link>
              <Link
                href="/auth/register"
                className="px-5 py-2.5 rounded-full text-sm font-bold bg-[#7954E8] hover:bg-[#5030AD] text-white shadow-sm shadow-[#7954E8]/30 active:scale-[0.97] transition whitespace-nowrap"
              >
                Get started
              </Link>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          className="lg:hidden p-2 rounded-xl text-[#29243A] hover:bg-[#FFF3E4] cursor-pointer"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X size={22} /> : <List size={22} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden absolute inset-x-0 top-[70px] bg-white border-b border-[#EDE3D5] shadow-music px-4 py-5 flex flex-col gap-2 z-50">
          {navItems.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#29243A] hover:bg-[#F2EDFF]"
            >
              {item.label}
            </Link>
          ))}
          <div className="flex gap-2 pt-2 border-t border-[#EDE3D5]">
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as SupportedLocale)}
              className="flex-1 border border-[#EDE3D5] rounded-xl px-3 py-2 text-sm bg-[#FFF9F1]"
            >
              {UI_LOCALES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="flex-1 border border-[#EDE3D5] rounded-xl px-3 py-2 text-sm font-mono bg-[#FFF9F1]"
            >
              {activeCurrencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>
          {user ? (
            <div className="flex gap-2 pt-2">
              <Link href={dashboardHref} onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2.5 rounded-full text-sm font-bold bg-[#7954E8] text-white">
                {dict.nav.dashboard}
              </Link>
              <button type="button" onClick={logout} className="px-4 py-2.5 rounded-full text-sm font-semibold border border-[#EDE3D5] text-[#29243A] cursor-pointer">
                {dict.nav.signOut}
              </button>
            </div>
          ) : (
            <div className="flex gap-2 pt-2">
              <Link href="/auth/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2.5 rounded-full text-sm font-bold border border-[#EDE3D5] text-[#29243A]">
                {dict.nav.signIn}
              </Link>
              <Link href="/auth/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2.5 rounded-full text-sm font-bold bg-[#7954E8] text-white">
                Get started
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
