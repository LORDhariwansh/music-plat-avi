"use client";

import Link from "next/link";
import { WarningCircle } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
      <SiteHeader />
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white border border-[#FFC8D0] shadow-music p-8 text-center space-y-4">
          <WarningCircle size={40} className="mx-auto text-[#FF7185]" weight="duotone" />
          <h1 className="font-display text-2xl font-extrabold text-[#29243A]">
            Something went out of tune
          </h1>
          <p className="text-sm text-[#584F6E]">
            {error.message || "An unexpected error occurred while loading this page."}
          </p>
          {error.digest && (
            <p className="text-[11px] font-mono text-[#786F8C]">Ref: {error.digest}</p>
          )}
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={reset}
              className="px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold cursor-pointer"
            >
              Try again
            </button>
            <Link
              href="/"
              className="px-5 py-2.5 rounded-full border border-[#DFD5FF] text-[#5030AD] text-sm font-bold"
            >
              Go home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
