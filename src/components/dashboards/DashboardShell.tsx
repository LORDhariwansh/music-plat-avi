"use client";

import React, { useState } from "react";
import Link from "next/link";
import { List, SignOut, X } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MusicianAvatar } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import type { RoleNavItem } from "@/lib/config/navigation";

interface DashboardShellProps {
  roleLabel: string;
  roleTone: "student" | "teacher" | "admin";
  navItems: RoleNavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  children: React.ReactNode;
}

const ROLE_STYLES = {
  student: {
    pill: "bg-[#F2EDFF] text-[#5030AD] border-[#DFD5FF]",
    active: "bg-[#7954E8] text-white shadow-sm shadow-[#7954E8]/30",
    bar: "from-[#7954E8] via-[#FF7185] to-[#FFD45C]",
  },
  teacher: {
    pill: "bg-[#E6FBF8] text-[#0E6E63] border-[#A7ECE3]",
    active: "bg-[#29243A] text-[#42D6C3] shadow-sm",
    bar: "from-[#29243A] via-[#5030AD] to-[#42D6C3]",
  },
  admin: {
    pill: "bg-[#EBF6FF] text-[#175B96] border-[#BCE0FD]",
    active: "bg-[#5030AD] text-white shadow-sm",
    bar: "from-[#5030AD] via-[#65B8F5] to-[#42D6C3]",
  },
} as const;

export function DashboardShell({
  roleLabel,
  roleTone,
  navItems,
  activeTab,
  onSelectTab,
  children,
}: DashboardShellProps) {
  const { user, logout } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const style = ROLE_STYLES[roleTone];

  const renderNavItem = (item: RoleNavItem) => {
    const isRouteLink = !item.tab;
    const isActive = item.tab === activeTab;
    const cls = `w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition text-left ${
      isActive
        ? style.active
        : "text-[#584F6E] hover:bg-[#FFF3E4] hover:text-[#29243A]"
    }`;

    if (isRouteLink) {
      return (
        <Link
          key={item.id}
          href={item.href}
          onClick={() => setSidebarOpen(false)}
          className={cls}
        >
          <span>{item.label}</span>
        </Link>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectTab(item.tab!);
          setSidebarOpen(false);
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.set("tab", item.tab!);
            window.history.replaceState({}, "", url.toString());
          }
        }}
        className={`${cls} cursor-pointer`}
      >
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
      <SiteHeader />

      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Mobile Sidebar Toggle */}
        <div className="lg:hidden flex items-center justify-between rounded-2xl bg-white border border-[#EDE3D5] px-4 py-2.5 shadow-card-soft">
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border uppercase ${style.pill}`}>
            {roleLabel}
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#29243A] cursor-pointer"
          >
            {sidebarOpen ? <X size={18} /> : <List size={18} />}
            Menu
          </button>
        </div>

        {/* Role-Specific Sidebar */}
        <aside
          className={`${
            sidebarOpen ? "block" : "hidden"
          } lg:block lg:col-span-3 xl:col-span-2 lg:sticky lg:top-[90px] rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft overflow-hidden`}
        >
          <div className={`h-2 bg-gradient-to-r ${style.bar}`} aria-hidden="true" />
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#F4ECE1]">
              <MusicianAvatar name={user?.full_name || roleLabel} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-display font-bold text-[#29243A] truncate">
                  {user?.full_name}
                </div>
                <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold border uppercase ${style.pill}`}>
                  {roleLabel}
                </span>
              </div>
            </div>

            <nav className="space-y-1" aria-label={`${roleLabel} navigation`}>
              {navItems.map(renderNavItem)}
            </nav>

            <div className="pt-3 border-t border-[#F4ECE1]">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-bold text-[#786F8C] hover:text-[#C82A46] hover:bg-[#FFF0F2] transition cursor-pointer"
              >
                <SignOut size={15} /> Sign out
              </button>
            </div>
          </div>
          <div className="piano-ribbon opacity-60" aria-hidden="true" />
        </aside>

        {/* Main Workspace */}
        <main className="lg:col-span-9 xl:col-span-10 space-y-6 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
