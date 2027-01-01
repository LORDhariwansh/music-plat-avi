"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  House,
  MusicNotes,
  UserCircle,
  VideoCamera,
} from "@phosphor-icons/react";
import { useApp } from "@/components/providers/AppProviders";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user } = useApp();

  // Hide inside full-screen live classroom
  if (pathname?.startsWith("/classroom/")) return null;

  const dashHref =
    user?.role === "admin"
      ? "/admin"
      : user?.role === "teacher"
      ? "/teacher"
      : user?.role === "teacher_applicant"
      ? "/apply-teacher"
      : "/student";

  const items = [
    { href: "/", label: "Home", icon: House },
    { href: "/teachers", label: "Explore", icon: Compass },
    { href: "/classroom/room_studio_live_01", label: "Studio", icon: VideoCamera },
    { href: user ? dashHref : "/onboarding", label: user ? "Hub" : "Learn", icon: MusicNotes },
    { href: user ? dashHref : "/auth/login", label: user ? "Account" : "Sign in", icon: UserCircle },
  ];

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#EDE3D5] px-2 flex items-center justify-around shadow-[0_-8px_24px_-12px_rgba(80,48,173,0.18)]"
      aria-label="Mobile navigation"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/"
            ? pathname === "/"
            : pathname?.startsWith(item.href.split("/").slice(0, 2).join("/"));
        return (
          <Link
            key={item.label}
            href={item.href}
            className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-2xl transition ${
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
