"use client";

import React from "react";
import { cn } from "@/lib/utils";

/* ---------- Deterministic Playful Musician Avatars ---------- */
const AVATAR_GRADIENTS = [
  "from-[#7954E8] via-[#6B46E5] to-[#65B8F5]",
  "from-[#FF7185] via-[#FF8FA0] to-[#FFD45C]",
  "from-[#42D6C3] via-[#2BBFB1] to-[#65B8F5]",
  "from-[#5030AD] via-[#7954E8] to-[#FF7185]",
  "from-[#65B8F5] via-[#5EA6EE] to-[#7954E8]",
  "from-[#FFD45C] via-[#FFB347] to-[#FF7185]",
];

export function MusicianAvatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const safe = name || "Music Teacher";
  let hash = 0;
  for (let i = 0; i < safe.length; i++) hash = (hash * 31 + safe.charCodeAt(i)) % 997;
  const grad = AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
  const initials = safe
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const sz =
    size === "sm"
      ? "w-9 h-9 text-xs rounded-xl"
      : size === "lg"
      ? "w-16 h-16 text-lg rounded-2xl"
      : size === "xl"
      ? "w-20 h-20 text-2xl rounded-3xl"
      : "w-12 h-12 text-sm rounded-2xl";

  return (
    <div
      className={cn(
        "relative inline-flex items-center justify-center font-display font-bold text-white bg-gradient-to-br shrink-0 shadow-sm ring-2 ring-white/80 select-none",
        grad,
        sz,
        className
      )}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

/* ---------- Expressive Animated Audio Waveform ---------- */
export function AudioWaveform({
  bars = 12,
  colorClass = "bg-[#7954E8]",
  active = true,
  className,
}: {
  bars?: number;
  colorClass?: string;
  active?: boolean;
  className?: string;
}) {
  const heights = [45, 78, 55, 95, 68, 86, 42, 92, 62, 74, 50, 82, 58, 90, 48];
  return (
    <div className={cn("flex items-end gap-[3px] h-7", className)} aria-hidden="true">
      {Array.from({ length: bars }).map((_, idx) => (
        <span
          key={idx}
          className={cn(
            "w-[3.5px] rounded-full transition-all",
            colorClass,
            active && "animate-wave-bar"
          )}
          style={{
            height: `${heights[idx % heights.length]}%`,
            animationDelay: `${(idx * 0.09).toFixed(2)}s`,
          }}
        />
      ))}
    </div>
  );
}

/* ---------- Semantic Color Badges ---------- */
const BADGE_VARIANTS = {
  purple: "bg-[#F2EDFF] text-[#5030AD] border-[#DFD5FF]",
  coral: "bg-[#FFF0F2] text-[#C82A46] border-[#FFC8D0]",
  yellow: "bg-[#FFF6D6] text-[#805B00] border-[#FFE08A]",
  turquoise: "bg-[#E6FBF8] text-[#0E6E63] border-[#A7ECE3]",
  sky: "bg-[#EBF6FF] text-[#175B96] border-[#BCE0FD]",
  neutral: "bg-[#F7F1E8] text-[#584F6E] border-[#E7DCCD]",
} as const;

export function ColorBadge({
  children,
  variant = "purple",
  className,
}: {
  children: React.ReactNode;
  variant?: keyof typeof BADGE_VARIANTS;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap",
        BADGE_VARIANTS[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

/* ---------- Reusable Tactile Stat Card ---------- */
const STAT_ACCENTS = {
  purple: "from-[#F2EDFF] to-white border-[#DFD5FF] text-[#5030AD] icon-bg-[#7954E8]",
  coral: "from-[#FFF0F2] to-white border-[#FFD4DC] text-[#C82A46]",
  yellow: "from-[#FFF7DA] to-white border-[#FFE291] text-[#8C6500]",
  turquoise: "from-[#E6FBF8] to-white border-[#B2EDE5] text-[#0E6E63]",
  sky: "from-[#EBF6FF] to-white border-[#C4E4FD] text-[#175B96]",
} as const;

export function JoyStatCard({
  label,
  value,
  sublabel,
  icon,
  tone = "purple",
}: {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  icon: React.ReactNode;
  tone?: keyof typeof STAT_ACCENTS;
}) {
  const iconColors = {
    purple: "bg-[#7954E8] text-white",
    coral: "bg-[#FF7185] text-white",
    yellow: "bg-[#FFD45C] text-[#29243A]",
    turquoise: "bg-[#42D6C3] text-[#142F2C]",
    sky: "bg-[#65B8F5] text-white",
  }[tone];

  return (
    <div
      className={cn(
        "rounded-3xl bg-gradient-to-br border p-5 shadow-card-soft transition-transform duration-200 hover:-translate-y-0.5",
        STAT_ACCENTS[tone]
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-[#584F6E]">{label}</span>
        <span className={cn("w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 shadow-xs", iconColors)}>
          {icon}
        </span>
      </div>
      <div className="text-2xl sm:text-3xl font-display font-bold text-[#29243A] mt-2 tracking-tight">
        {value}
      </div>
      {sublabel && <div className="text-[11px] font-medium text-[#786F8C] mt-1">{sublabel}</div>}
    </div>
  );
}

/* ---------- Lightweight Celebration Confetti Burst ---------- */
export function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;
  const pieces = [
    { c: "#7954E8", dx: "-70px", dy: "-58px", rot: "-140deg" },
    { c: "#FF7185", dx: "-34px", dy: "-78px", rot: "110deg" },
    { c: "#FFD45C", dx: "8px", dy: "-84px", rot: "-90deg" },
    { c: "#42D6C3", dx: "44px", dy: "-68px", rot: "160deg" },
    { c: "#65B8F5", dx: "74px", dy: "-48px", rot: "95deg" },
    { c: "#7954E8", dx: "-52px", dy: "-28px", rot: "120deg" },
    { c: "#FFD45C", dx: "52px", dy: "-22px", rot: "-130deg" },
    { c: "#FF7185", dx: "-12px", dy: "-52px", rot: "200deg" },
    { c: "#42D6C3", dx: "24px", dy: "-44px", rot: "-180deg" },
    { c: "#65B8F5", dx: "-64px", dy: "-74px", rot: "75deg" },
  ];
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center" aria-hidden="true">
      <div className="relative">
        {pieces.map((p, i) => (
          <span
            key={i}
            className="absolute w-2.5 h-2.5 rounded-sm"
            style={{
              backgroundColor: p.c,
              animation: "confettiPop 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards",
              ["--dx" as string]: p.dx,
              ["--dy" as string]: p.dy,
              ["--rot" as string]: p.rot,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/* ---------- Musical Background Floating Notes Accent (subtle!) ---------- */
export function FloatingMusicNotes() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      <span className="animate-float-note absolute top-6 right-[8%] text-3xl font-serif text-[#FF7185]/35">♪</span>
      <span className="animate-float-note-slow absolute bottom-10 right-[22%] text-4xl font-serif text-[#7954E8]/25">♫</span>
      <span className="animate-float-note absolute top-20 left-[4%] text-2xl font-serif text-[#42D6C3]/45">𝄞</span>
      <span className="animate-float-note-slow absolute bottom-16 left-[12%] text-2xl font-serif text-[#FFD45C]/60">♩</span>
    </div>
  );
}

/* ---------- Status Pill Helper ---------- */
export function StatusPill({ status }: { status: string }) {
  const s = status.toLowerCase();
  let variant: keyof typeof BADGE_VARIANTS = "neutral";
  if (["approved", "approved_shared", "confirmed", "succeeded", "paid", "verified", "reviewed", "completed", "resolved"].includes(s)) {
    variant = "turquoise";
  } else if (["pending", "pending_payment", "pending_teacher_review", "interview_scheduled", "documents_under_review", "submitted", "submitted_review"].includes(s)) {
    variant = "yellow";
  } else if (["rejected", "failed", "refunded", "cancelled", "open", "flagged"].includes(s)) {
    variant = "coral";
  } else if (["in_progress", "live", "active", "interview_completed"].includes(s)) {
    variant = "purple";
  } else {
    variant = "sky";
  }
  return <ColorBadge variant={variant} className="capitalize">{status.replace(/_/g, " ")}</ColorBadge>;
}

/* ---------- Subtle Skeleton Loader ---------- */
export function PageSkeleton() {
  return (
    <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-10 space-y-6">
      <div className="h-28 rounded-3xl bg-gradient-to-r from-[#F2EDFF] via-[#FFF0F2] to-[#EBF6FF] animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-3xl bg-white border border-[#EDE3D5] animate-pulse" />
        ))}
      </div>
      <div className="h-64 rounded-3xl bg-white border border-[#EDE3D5] animate-pulse" />
    </div>
  );
}
