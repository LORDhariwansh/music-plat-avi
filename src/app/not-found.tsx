import Link from "next/link";
import { SiteHeader } from "@/components/layout/SiteHeader";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
      <SiteHeader />
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white border border-[#EDE3D5] shadow-music p-8 text-center space-y-4">
          <div className="text-5xl font-display font-extrabold text-[#7954E8]">404</div>
          <h1 className="font-display text-2xl font-extrabold text-[#29243A]">Page not found</h1>
          <p className="text-sm text-[#584F6E]">
            We couldn&apos;t find that studio room or page. Head back to continue making music.
          </p>
          <Link
            href="/"
            className="inline-block px-6 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold"
          >
            Back home
          </Link>
        </div>
      </main>
    </div>
  );
}
