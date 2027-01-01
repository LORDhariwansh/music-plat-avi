import Link from "next/link";
import { BRAND_CONFIG } from "@/lib/config/brand";
import { BrandMark } from "./SiteHeader";

export function SiteFooter() {
  return (
    <footer className="mt-20 pb-16 lg:pb-0">
      <div className="piano-ribbon opacity-90" aria-hidden="true" />
      <div className="bg-white border-t border-[#EDE3D5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1 space-y-3">
            <BrandMark />
            <p className="text-sm text-[#584F6E] leading-relaxed max-w-xs">
              Where curious musicians meet auditioned educators, see every chord in real time, and turn live lessons into joyful momentum.
            </p>
            <div className="flex items-center gap-2 pt-1" aria-hidden="true">
              <span className="w-3 h-3 rounded-full bg-[#7954E8]" />
              <span className="w-3 h-3 rounded-full bg-[#FF7185]" />
              <span className="w-3 h-3 rounded-full bg-[#FFD45C]" />
              <span className="w-3 h-3 rounded-full bg-[#42D6C3]" />
              <span className="w-3 h-3 rounded-full bg-[#65B8F5]" />
            </div>
          </div>
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5030AD] mb-3">Learners</h3>
            <ul className="space-y-2 text-sm text-[#584F6E]">
              <li><Link href="/teachers" className="hover:text-[#7954E8] font-medium">Find Teachers</Link></li>
              <li><Link href="/onboarding" className="hover:text-[#7954E8] font-medium">Student Onboarding</Link></li>
              <li><Link href="/auth/register" className="hover:text-[#7954E8] font-medium">Start Free Trial</Link></li>
              <li><Link href="/student/dashboard" className="hover:text-[#7954E8] font-medium">Student Dashboard</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#C82A46] mb-3">Educators</h3>
            <ul className="space-y-2 text-sm text-[#584F6E]">
              <li><Link href="/apply-teacher" className="hover:text-[#7954E8] font-medium">Apply to Teach</Link></li>
              <li><Link href="/teacher/dashboard" className="hover:text-[#7954E8] font-medium">Teacher Studio</Link></li>
              <li><Link href="/auth/login" className="hover:text-[#7954E8] font-medium">Sign in</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0E6E63] mb-3">Global Community</h3>
            <ul className="space-y-2 text-sm text-[#584F6E]">
              <li>Auditioned & verified educators</li>
              <li>Consent-based lesson recording</li>
              <li>Multi-currency & timezone ready</li>
              <li className="text-[#786F8C] font-mono text-xs pt-1">{BRAND_CONFIG.supportEmail}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[#F4ECE1] py-5 px-4 sm:px-6 bg-[#FFF9F1]/60">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#786F8C]">
            <span>© {new Date().getFullYear()} {BRAND_CONFIG.name}. Made for musicians everywhere.</span>
            <span>WebRTC · LiveKit · Supabase · Stripe Connect · Razorpay · Web MIDI</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
