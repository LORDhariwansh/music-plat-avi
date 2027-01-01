"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarBlank,
  ChatCircle,
  Compass,
  CurrencyDollar,
  Gear,
  House,
  MusicNotes,
  ShieldCheck,
  UserCircle,
  Users,
} from "@phosphor-icons/react";
import { useApp } from "@/components/providers/AppProviders";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user, loadingAuth } = useApp();

  // Classroom renders its own role-aware Studio Navbar so nothing overlaps video/chords/controls
  if (pathname?.startsWith("/classroom/")) return null;
  if (loadingAuth) return null;

  let items: { href: string; label: string; icon: React.ElementType }[];
  if (user?.role === "teacher") {
    items = [
      { href: "/teacher/dashboard", label: "Studio", icon: House },
      { href: "/teacher/dashboard?tab=classes", label: "Classes", icon: CalendarBlank },
      { href: "/teacher/dashboard?tab=students", label: "Students", icon: Users },
      { href: "/teacher/dashboard?tab=earnings", label: "Earnings", icon: CurrencyDollar },
      { href: "/teacher/dashboard?tab=messages", label: "Messages", icon: ChatCircle },
    ];
  } else if (user?.role === "admin") {
    items = [
      { href: "/admin/dashboard?tab=overview", label: "Overview", icon: House },
      { href: "/admin/dashboard?tab=applications", label: "Apps", icon: ShieldCheck },
      { href: "/admin/dashboard?tab=teachers", label: "Teachers", icon: Users },
      { href: "/admin/dashboard?tab=finance", label: "Payments", icon: CurrencyDollar },
      { href: "/admin/dashboard?tab=policies", label: "Settings", icon: Gear },
    ];
  } else if (user?.role === "student") {
    items = [
      { href: "/student/dashboard", label: "Hub", icon: House },
      { href: "/teachers", label: "Teachers", icon: Compass },
      { href: "/student/dashboard?tab=bookings", label: "Classes", icon: CalendarBlank },
      { href: "/student/dashboard?tab=homework", label: "Practice", icon: MusicNotes },
      { href: "/student/dashboard?tab=messages", label: "Messages", icon: ChatCircle },
    ];
  } else {
    items = [
      { href: "/", label: "Home", icon: House },
      { href: "/teachers", label: "Teachers", icon: Compass },
      { href: "/apply-teacher", label: "Teach", icon: MusicNotes },
      { href: "/auth/login", label: "Sign in", icon: UserCircle },
    ];
  }

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#EDE3D5] px-2 flex items-center justify-around shadow-[0_-8px_24px_-12px_rgba(80,48,173,0.18)]"
      aria-label="Mobile role navigation"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const base = item.href.split("?")[0];
        const active = base === "/" ? pathname === "/" : pathname === base && !item.href.includes("?");
        return (
          <Link
            key={item.label}
            href={item.href}
            className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-2xl transition min-w-[54px] ${
              active
                ? "text-[#7954E8] bg-[#F2EDFF]"
                : "text-[#786F8C] hover:text-[#29243A]"
            }`}
          >
            <Icon size={20} weight={active ? "fill" : "regular"} />
            <span className="text-[10px] font-bold">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
