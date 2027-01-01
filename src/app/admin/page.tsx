"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle,
  CurrencyDollar,
  Gear,
  ShieldCheck,
  Users,
  VideoCamera,
  WarningCircle,
} from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ColorBadge, JoyStatCard, PageSkeleton, StatusPill } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { formatMoney } from "@/lib/utils";

type AdminTab = "overview" | "applications" | "finance" | "policies" | "users" | "audit";

export default function AdminDashboardPage() {
  const { user, loadingAuth } = useApp();
  const [tab, setTab] = useState<AdminTab>("applications");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  const [evalApp, setEvalApp] = useState<Record<string, unknown> | null>(null);
  const [scores, setScores] = useState({
    score_instrument_proficiency: 5, score_teaching_ability: 4, score_communication: 5,
    score_musical_knowledge: 4, score_professionalism: 5, score_technical_readiness: 4,
  });
  const [evalNotes, setEvalNotes] = useState("");
  const [evalRec, setEvalRec] = useState<"approve" | "reject" | "resubmission_requested">("approve");

  const [trialDays, setTrialDays] = useState(3);
  const [freeDemos, setFreeDemos] = useState(1);
  const [commPct, setCommPct] = useState(18);
  const [enforceFp, setEnforceFp] = useState(true);
  const [couponCode, setCouponCode] = useState("");
  const [couponPct, setCouponPct] = useState(10);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
        if (d.policy) {
          setTrialDays(d.policy.trial_window_days);
          setFreeDemos(d.policy.free_demo_limit);
          setCommPct(d.policy.platform_commission_pct);
          setEnforceFp(Boolean(d.policy.enforce_identity_fingerprint));
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!loadingAuth && user?.role === "admin") load();
    if (!loadingAuth && user?.role !== "admin") setLoading(false);
  }, [loadingAuth, user, load]);

  const notify = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };

  const appAction = async (appId: string, body: Record<string, unknown>, msg: string) => {
    const res = await fetch(`/api/admin/applications/${appId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) { notify(msg); load(); }
  };

  const submitEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalApp) return;
    await appAction(String(evalApp.id), { action: "submit_evaluation", ...scores, overall_notes: evalNotes, recommendation: evalRec }, "Interview rubric saved & audited!");
    setEvalApp(null);
  };

  const savePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/policies", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "demo_policy", trial_window_days: trialDays, free_demo_limit: freeDemos, platform_commission_pct: commPct, enforce_identity_fingerprint: enforceFp }),
    });
    if (res.ok) { notify("Global policy updated."); load(); }
  };

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    const res = await fetch("/api/admin/policies", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "coupon", code: couponCode, discount_pct: couponPct }) });
    if (res.ok) { notify(`Coupon ${couponCode.toUpperCase()} saved.`); setCouponCode(""); load(); }
  };

  const financeAction = async (payload: Record<string, unknown>, msg: string) => {
    const res = await fetch("/api/admin/finance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    if (res.ok) { notify(msg); load(); }
  };

  if (loadingAuth || loading) return <div className="min-h-screen bg-[#FFF9F1] flex flex-col"><SiteHeader /><PageSkeleton /></div>;

  if (!user || user.role !== "admin") {
    return (
      <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
        <SiteHeader />
        <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
          <WarningCircle size={36} className="mx-auto text-[#FF7185]" />
          <h1 className="font-display text-2xl font-extrabold text-[#29243A]">Administrator access required</h1>
          <Link href="/auth/login" className="inline-block px-6 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold">Sign in</Link>
        </div>
      </div>
    );
  }

  const stats = (data?.stats || {}) as Record<string, number>;
  const applications = (data?.applications || []) as Record<string, unknown>[];
  const teachers = (data?.teachers || []) as Record<string, unknown>[];
  const students = (data?.students || []) as Record<string, unknown>[];
  const payments = (data?.payments || []) as Record<string, unknown>[];
  const payouts = (data?.payouts || []) as Record<string, unknown>[];
  const coupons = (data?.coupons || []) as Record<string, unknown>[];
  const currencies = (data?.currencies || []) as Record<string, unknown>[];
  const reviews = (data?.reviews || []) as Record<string, unknown>[];
  const disputes = (data?.disputes || []) as Record<string, unknown>[];
  const liveClasses = (data?.liveClasses || []) as Record<string, unknown>[];
  const auditLogs = (data?.auditLogs || []) as Record<string, unknown>[];

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 pb-24 lg:pb-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <ColorBadge variant="purple" className="uppercase"><ShieldCheck size={13} weight="fill" /> Operations Control Plane</ColorBadge>
            <h1 className="font-display text-3xl font-extrabold text-[#29243A] mt-2">Admin Command Center</h1>
          </div>
        </div>

        {toast && <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] px-4 py-3 text-sm font-semibold text-[#0E6E63] animate-pop-in">{toast}</div>}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <JoyStatCard label="Teachers" value={stats.approvedTeachers || 0} icon={<CheckCircle size={16} weight="fill" />} tone="turquoise" />
          <JoyStatCard label="Applicants" value={stats.pendingApplications || 0} icon={<Users size={16} weight="fill" />} tone="yellow" />
          <JoyStatCard label="Students" value={stats.totalStudents || 0} icon={<Users size={16} weight="fill" />} tone="sky" />
          <JoyStatCard label="GMV (USD)" value={formatMoney(stats.gmvUsdCents || 0, "USD")} icon={<CurrencyDollar size={16} weight="fill" />} tone="purple" />
          <JoyStatCard label="Commissions" value={formatMoney(stats.commissionUsdCents || 0, "USD")} icon={<CurrencyDollar size={16} weight="fill" />} tone="turquoise" />
          <JoyStatCard label="Disputes" value={stats.openDisputes || 0} icon={<WarningCircle size={16} weight="fill" />} tone="coral" />
        </div>

        <nav className="flex gap-1.5 overflow-x-auto pb-1">
          {([
            { id: "applications", label: `Vetting (${applications.length})`, icon: CheckCircle },
            { id: "overview", label: "Live & Broadcast", icon: VideoCamera },
            { id: "finance", label: "Payments & Payouts", icon: CurrencyDollar },
            { id: "policies", label: "Policies & Tax", icon: Gear },
            { id: "users", label: "Users & Moderation", icon: Users },
            { id: "audit", label: `Audit Logs (${auditLogs.length})`, icon: ShieldCheck },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition ${tab === t.id ? "bg-[#7954E8] text-white shadow-sm" : "bg-white border border-[#EDE3D5] text-[#584F6E] hover:border-[#7954E8]"}`}>
                <Icon size={15} weight={tab === t.id ? "fill" : "duotone"} /> {t.label}
              </button>
            );
          })}
        </nav>

        {tab === "applications" && (
          <div className="space-y-4">
            {applications.map((a) => (
              <div key={String(a.id)} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-extrabold text-[#29243A]">{String(a.full_name)}</h2>
                      <StatusPill status={String(a.status)} />
                    </div>
                    <div className="text-xs text-[#786F8C] font-mono">{String(a.email)} · {String(a.country_code)} ({String(a.timezone)}) · {String(a.experience_years)} yrs · {formatMoney(Number(a.expected_hourly_rate_cents), String(a.currency))}/hr</div>
                    <div className="text-xs text-[#29243A]">
                      <strong>Credentials:</strong> {String(a.certifications_summary)}
                      {a.doc_file_id ? <a href={`/api/uploads/${String(a.doc_file_id)}`} target="_blank" rel="noreferrer" className="ml-2 text-[#7954E8] font-bold underline">View document</a> : null}
                    </div>
                    <p className="text-sm text-[#584F6E] max-w-3xl">{String(a.bio)}</p>
                  </div>
                  {a.interview_room_id ? <Link href={`/classroom/${String(a.interview_room_id)}`} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#29243A] text-white text-xs font-bold whitespace-nowrap w-fit"><VideoCamera size={14} /> Open interview</Link> : null}
                </div>

                {a.score_instrument_proficiency ? (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-3 border-t border-[#F4ECE1] text-xs font-mono">
                    <div>Instrument: <strong>{String(a.score_instrument_proficiency)}/5</strong></div>
                    <div>Teaching: <strong>{String(a.score_teaching_ability)}/5</strong></div>
                    <div>Comm: <strong>{String(a.score_communication)}/5</strong></div>
                    <div>Knowledge: <strong>{String(a.score_musical_knowledge)}/5</strong></div>
                    <div>Prof.: <strong>{String(a.score_professionalism)}/5</strong></div>
                    <div>Tech: <strong>{String(a.score_technical_readiness)}/5</strong></div>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2 pt-3 border-t border-[#F4ECE1]">
                  <button type="button" onClick={() => appAction(String(a.id), { action: "review_documents", verifyDocument: true }, "Documents verified")} className="px-3.5 py-1.5 rounded-full border border-[#DFD5FF] text-xs font-bold text-[#5030AD] cursor-pointer">Verify docs</button>
                  <button type="button" onClick={() => appAction(String(a.id), { action: "schedule_interview" }, "Interview scheduled")} className="px-3.5 py-1.5 rounded-full border border-[#DFD5FF] text-xs font-bold text-[#5030AD] cursor-pointer">Schedule interview</button>
                  <button type="button" onClick={() => { setEvalApp(a); setEvalNotes(String(a.interview_notes || "")); }} className="px-3.5 py-1.5 rounded-full bg-[#29243A] text-white text-xs font-bold cursor-pointer">Score rubric</button>
                  {a.status !== "approved" && (
                    <button type="button" onClick={() => appAction(String(a.id), { action: "approve", reason: "Passed live audition & credential check" }, "Teacher approved & published!")} className="px-4 py-1.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-xs font-extrabold cursor-pointer">Approve & publish</button>
                  )}
                  <button type="button" onClick={() => appAction(String(a.id), { action: "request_resubmission", reason: "Please upload clearer documentation." }, "Resubmission requested")} className="px-3.5 py-1.5 rounded-full bg-[#FFF6D6] border border-[#FFE08A] text-[#805B00] text-xs font-bold cursor-pointer">Resubmission</button>
                  <button type="button" onClick={() => appAction(String(a.id), { action: "reject", reason: "Did not meet audition threshold." }, "Application rejected")} className="px-3.5 py-1.5 rounded-full bg-[#FFF0F2] border border-[#FFC8D0] text-[#C82A46] text-xs font-bold cursor-pointer">Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h2 className="font-display font-extrabold text-[#29243A]">Active & upcoming classes</h2>
              {liveClasses.map((lc) => (
                <div key={String(lc.id)} className="flex items-center justify-between py-2.5 border-b border-[#F4ECE1] last:border-0 text-sm">
                  <div><div className="font-bold text-[#29243A]">{String(lc.title)}</div><div className="text-xs text-[#786F8C]">{String(lc.teacher_name)} · {String(lc.student_name)}</div></div>
                  <Link href={`/classroom/${String(lc.room_id)}`} className="text-xs font-bold text-[#7954E8]">Monitor →</Link>
                </div>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); financeAction({ action: "broadcast_notification", title: broadcastTitle, body: broadcastBody, audience: "all" }, "Broadcast dispatched"); setBroadcastTitle(""); setBroadcastBody(""); }} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h2 className="font-display font-extrabold text-[#29243A]">Broadcast notification</h2>
              <input required value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} placeholder="Title" className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2 text-sm" />
              <textarea required rows={3} value={broadcastBody} onChange={(e) => setBroadcastBody(e.target.value)} placeholder="Message to all active accounts…" className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">Send broadcast</button>
            </form>
          </div>
        )}

        {tab === "finance" && (
          <div className="space-y-6">
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 overflow-x-auto">
              <h2 className="font-display font-extrabold text-[#29243A] mb-3">Transactions & commission ledger</h2>
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#EDE3D5] text-xs uppercase text-[#786F8C]"><tr><th className="py-2 pr-3">Student</th><th className="py-2 pr-3">Teacher</th><th className="py-2 pr-3">Total</th><th className="py-2 pr-3">Commission</th><th className="py-2 pr-3">Status</th><th className="py-2">Action</th></tr></thead>
                <tbody className="divide-y divide-[#F4ECE1]">
                  {payments.map((p) => (
                    <tr key={String(p.id)}>
                      <td className="py-2.5 pr-3 font-medium">{String(p.student_name)}</td>
                      <td className="py-2.5 pr-3 text-[#584F6E]">{String(p.teacher_name || "—")}</td>
                      <td className="py-2.5 pr-3 font-mono font-bold">{formatMoney(Number(p.total_cents), String(p.currency))}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#0F9D8C] font-bold">{p.commission_cents ? formatMoney(Number(p.commission_cents), String(p.currency)) : "—"}</td>
                      <td className="py-2.5 pr-3"><StatusPill status={String(p.status)} /></td>
                      <td className="py-2.5">{p.status === "succeeded" && Number(p.total_cents) > 0 && <button type="button" onClick={() => financeAction({ action: "refund", paymentId: String(p.id), reason: "Admin refund" }, "Refund processed")} className="text-xs font-bold text-[#C82A46] cursor-pointer">Refund</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
              <h2 className="font-display font-extrabold text-[#29243A]">Teacher payouts</h2>
              {payouts.map((po) => (
                <div key={String(po.id)} className="flex items-center justify-between py-3 border-b border-[#F4ECE1] last:border-0 text-sm">
                  <div><div className="font-bold">{String(po.teacher_name)} — <span className="font-mono">{formatMoney(Number(po.amount_cents), String(po.currency))}</span></div><div className="text-xs font-mono text-[#786F8C]">{String(po.period_start)} → {String(po.period_end)}</div></div>
                  <div className="flex items-center gap-2"><StatusPill status={String(po.status)} />{po.status === "pending" && <button type="button" onClick={() => financeAction({ action: "approve_payout", payoutId: String(po.id) }, "Payout released")} className="px-4 py-1.5 rounded-full bg-[#42D6C3] text-[#142F2C] text-xs font-extrabold cursor-pointer">Approve</button>}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "policies" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={savePolicies} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <h2 className="font-display font-extrabold text-[#29243A]">Demo & Commission Policy</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Trial window (days)</label><input type="number" min={0} max={30} value={trialDays} onChange={(e) => setTrialDays(Number(e.target.value))} className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
                <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Free demos / student</label><input type="number" min={0} max={5} value={freeDemos} onChange={(e) => setFreeDemos(Number(e.target.value))} className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
              </div>
              <div className="space-y-1"><label className="text-xs font-bold text-[#584F6E]">Platform commission (%)</label><input type="number" min={0} max={45} step={0.5} value={commPct} onChange={(e) => setCommPct(Number(e.target.value))} className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" /></div>
              <label className="flex items-center gap-2 text-sm text-[#584F6E] font-medium"><input type="checkbox" checked={enforceFp} onChange={(e) => setEnforceFp(e.target.checked)} className="accent-[#7954E8]" /> Enforce multi-account free-demo anti-abuse checks</label>
              <button type="submit" className="px-6 py-2.5 rounded-full bg-[#7954E8] text-white text-sm font-bold cursor-pointer">Save policy</button>
            </form>
            <div className="space-y-6">
              <form onSubmit={createCoupon} className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <h2 className="font-display font-extrabold text-[#29243A]">Promotional coupons</h2>
                <div className="flex gap-2">
                  <input value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="SPRING20" className="flex-1 rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono uppercase" />
                  <input type="number" min={1} max={100} value={couponPct} onChange={(e) => setCouponPct(Number(e.target.value))} className="w-20 rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm font-mono" />
                  <button type="submit" className="px-4 py-2 rounded-full bg-[#29243A] text-white text-xs font-bold cursor-pointer">Add %</button>
                </div>
                <div className="flex flex-wrap gap-2">{coupons.map((c) => <ColorBadge key={String(c.code)} variant="yellow" className="font-mono"><strong>{String(c.code)}</strong> ({c.discount_pct ? `${String(c.discount_pct)}%` : formatMoney(Number(c.discount_flat_cents), String(c.currency))}) · {String(c.redemptions_used)} used</ColorBadge>)}</div>
              </form>
              <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-2">
                <h2 className="font-display font-extrabold text-[#29243A]">Currencies & regional tax</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">{currencies.map((cur) => <div key={String(cur.code)} className="rounded-2xl border border-[#EDE3D5] bg-[#FFF9F1] p-2.5"><div className="font-bold text-[#29243A]">{String(cur.code)} ({String(cur.symbol)})</div><div className="text-[#786F8C]">{String(cur.tax_label)} {String(cur.default_tax_pct)}%</div></div>)}</div>
              </div>
            </div>
          </div>
        )}

        {tab === "users" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <h2 className="font-display font-extrabold text-[#29243A]">Students ({students.length})</h2>
                {students.map((s) => (
                  <div key={String(s.id)} className="flex items-center justify-between py-2 border-b border-[#F4ECE1] last:border-0 text-xs">
                    <div><div className="font-bold text-[#29243A]">{String(s.full_name)}</div><div className="font-mono text-[#786F8C]">{String(s.email)} · Demo {String(s.free_demos_used || 0)}/{String(s.free_demos_allowed || 1)}</div></div>
                    <button type="button" onClick={() => financeAction({ action: "toggle_suspend", userId: String(s.id), suspend: !s.is_suspended }, "Account status updated")} className="px-3 py-1 rounded-full border border-[#DFD5FF] text-[#5030AD] font-bold cursor-pointer">{s.is_suspended ? "Unsuspend" : "Suspend"}</button>
                  </div>
                ))}
              </div>
              <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <h2 className="font-display font-extrabold text-[#29243A]">Reviews moderation ({reviews.length})</h2>
                {reviews.map((r) => (
                  <div key={String(r.id)} className="py-2 border-b border-[#F4ECE1] last:border-0 text-xs flex justify-between gap-2">
                    <div><div className="font-bold">{String(r.student_name)} → {String(r.teacher_name)} ({String(r.rating)}/5)</div><div className="text-[#584F6E]">{String(r.comment)}</div></div>
                    <button type="button" onClick={() => financeAction({ action: "moderate_review", reviewId: String(r.id), isVisible: !r.is_visible }, "Review updated")} className="px-3 py-1 rounded-full border border-[#DFD5FF] text-[#5030AD] font-bold h-fit cursor-pointer">{r.is_visible ? "Hide" : "Show"}</button>
                  </div>
                ))}
              </div>
            </div>
            {disputes.length > 0 && (
              <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                <h2 className="font-display font-extrabold text-[#29243A]">Reports & disputes ({disputes.length})</h2>
                {disputes.map((d) => (
                  <div key={String(d.id)} className="flex items-center justify-between py-2 border-b border-[#F4ECE1] last:border-0 text-xs">
                    <div><div className="font-bold">{String(d.reporter_name)} · {String(d.category)}</div><div className="text-[#584F6E]">{String(d.description)}</div></div>
                    {d.status === "open" && <button type="button" onClick={() => financeAction({ action: "resolve_dispute", disputeId: String(d.id), status: "resolved" }, "Dispute resolved")} className="px-3.5 py-1.5 rounded-full bg-[#42D6C3] text-[#142F2C] font-bold cursor-pointer">Resolve</button>}
                  </div>
                ))}
              </div>
            )}
            <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-2">
              <h2 className="font-display font-extrabold text-[#29243A]">Published teachers ({teachers.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">{teachers.map((t) => <div key={String(t.user_id)} className="rounded-2xl bg-[#FFF9F1] border border-[#EDE3D5] p-3 flex justify-between"><span className="font-bold">{String(t.full_name)}</span><ColorBadge variant="turquoise">published</ColorBadge></div>)}</div>
            </div>
          </div>
        )}

        {tab === "audit" && (
          <div className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#FFF3E4]/60 border-b border-[#EDE3D5] uppercase text-[#584F6E]"><tr><th className="py-3.5 px-4">Timestamp</th><th className="py-3.5 px-4">Actor</th><th className="py-3.5 px-4">Action</th><th className="py-3.5 px-4">Entity</th></tr></thead>
              <tbody className="divide-y divide-[#F4ECE1] font-mono">
                {auditLogs.map((l) => (
                  <tr key={String(l.id)}>
                    <td className="py-2.5 px-4 text-[#786F8C]">{new Date(String(l.created_at)).toLocaleString()}</td>
                    <td className="py-2.5 px-4 font-sans font-bold text-[#29243A]">{String(l.actor_name || l.actor_role)}</td>
                    <td className="py-2.5 px-4 text-[#5030AD] font-bold">{String(l.action)}</td>
                    <td className="py-2.5 px-4 text-[#584F6E]">{String(l.entity_type)}:{String(l.entity_id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {evalApp && (
        <div className="fixed inset-0 z-50 bg-[#29243A]/60 flex items-center justify-center p-4">
          <form onSubmit={submitEvaluation} className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-music">
            <h2 className="font-display text-lg font-extrabold text-[#29243A]">Audition rubric — {String(evalApp.full_name)}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {([
                ["score_instrument_proficiency", "Instrument proficiency"],
                ["score_teaching_ability", "Teaching ability"],
                ["score_communication", "Communication"],
                ["score_musical_knowledge", "Musical knowledge"],
                ["score_professionalism", "Professionalism"],
                ["score_technical_readiness", "Technical readiness"],
              ] as const).map(([key, label]) => (
                <div key={key} className="space-y-1"><label className="font-bold text-[#584F6E]">{label}: {scores[key]}/5</label><input type="range" min={1} max={5} value={scores[key]} onChange={(e) => setScores((s) => ({ ...s, [key]: Number(e.target.value) }))} className="w-full accent-[#7954E8]" /></div>
              ))}
            </div>
            <select value={evalRec} onChange={(e) => setEvalRec(e.target.value as typeof evalRec)} className="w-full rounded-xl border border-[#EDE3D5] px-3 py-2 text-sm bg-white"><option value="approve">Approve</option><option value="resubmission_requested">Request resubmission</option><option value="reject">Reject</option></select>
            <textarea rows={3} value={evalNotes} onChange={(e) => setEvalNotes(e.target.value)} placeholder="Interview notes…" className="w-full rounded-2xl border border-[#EDE3D5] px-3.5 py-2 text-sm" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEvalApp(null)} className="px-4 py-2 rounded-full border border-[#EDE3D5] text-xs font-bold cursor-pointer">Cancel</button><button type="submit" className="px-5 py-2 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">Save evaluation</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
