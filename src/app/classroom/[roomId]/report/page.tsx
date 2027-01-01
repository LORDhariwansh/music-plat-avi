"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle, Clock, MusicNotes, Notebook, Sparkle } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ChordDiagram } from "@/components/music/ChordDiagram";
import { ColorBadge, ConfettiBurst, StatusPill } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";

interface ReportData {
  id: string;
  room_id: string;
  teacher_name: string;
  student_name: string | null;
  instrument: string;
  lesson_date: string;
  duration_mins: number;
  topics_covered: string[];
  theory_concepts: string[];
  chords_covered: string[];
  notes_practised: string[];
  techniques: string[];
  exercises_completed: string[];
  teacher_comments: string;
  areas_to_improve: string[];
  homework_plan: { title: string; minutes: number; detail: string }[];
  recommended_practice_mins: number;
  suggested_next_lesson: string;
  flashcards: { front: string; back: string }[];
  quiz: { question: string; options: string[]; answerIndex: number }[];
  chapters: { time: string; label: string }[];
  generation_source: string;
  status: string;
}

export default function LessonReportPage() {
  const params = useParams<{ roomId: string }>();
  const { user } = useApp();
  const [report, setReport] = useState<ReportData | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [comments, setComments] = useState("");
  const [nextLesson, setNextLesson] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [revealedCards, setRevealedCards] = useState<Set<number>>(new Set());
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [checkedTasks, setCheckedTasks] = useState<number[]>([]);
  const [confetti, setConfetti] = useState(false);

  const storageKey = `tb_journal_checks_${params.roomId}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setCheckedTasks(JSON.parse(saved));
    } catch { /* ignore */ }
  }, [storageKey]);

  useEffect(() => {
    fetch(`/api/classroom/${encodeURIComponent(params.roomId)}/report`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) { setError(d.error || "Report unavailable"); return; }
        setReport(d.report);
        setCanEdit(Boolean(d.canEdit));
        setComments(d.report.teacher_comments || "");
        setNextLesson(d.report.suggested_next_lesson || "");
      });
  }, [params.roomId]);

  const toggleTask = (idx: number) => {
    setCheckedTasks((prev) => {
      const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* ignore */ }
      if (report && next.length === report.homework_plan.length && next.length > 0 && !prev.includes(idx)) {
        setConfetti(true);
        setTimeout(() => setConfetti(false), 1100);
      }
      return next;
    });
  };

  const saveReport = async (approveAndShare: boolean) => {
    setSaving(true);
    setSavedMsg("");
    try {
      const res = await fetch(`/api/classroom/${encodeURIComponent(params.roomId)}/report`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacher_comments: comments, suggested_next_lesson: nextLesson, approveAndShare }),
      });
      const data = await res.json();
      if (res.ok) {
        setReport(data.report);
        setSavedMsg(approveAndShare ? "Practice Journal shared! Homework added to student dashboard." : "Draft saved.");
        if (approveAndShare) { setConfetti(true); setTimeout(() => setConfetti(false), 1100); }
      }
    } finally {
      setSaving(false);
    }
  };

  const checklistPct = report && report.homework_plan.length > 0
    ? Math.round((checkedTasks.length / report.homework_plan.length) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-[#FFF9F1] flex flex-col">
      <ConfettiBurst active={confetti} />
      <SiteHeader />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 pb-24 lg:pb-12 space-y-6">
        <Link href={user?.role === "teacher" ? "/teacher" : "/student"} className="inline-flex items-center gap-1.5 text-sm font-bold text-[#5030AD] hover:underline">
          <ArrowLeft size={16} /> Back to hub
        </Link>

        {error ? (
          <div className="rounded-3xl border border-[#FFE08A] bg-[#FFF7DA] p-6 text-sm font-semibold text-[#805B00]">{error}</div>
        ) : !report ? (
          <div className="h-64 rounded-3xl bg-white border border-[#EDE3D5] animate-pulse" />
        ) : (
          <>
            {/* Journal Cover */}
            <section className="rounded-3xl overflow-hidden bg-white border border-[#EDE3D5] shadow-music">
              <div className="bg-gradient-to-r from-[#7954E8] via-[#FF7185] to-[#FFD45C] p-7 text-white flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-[11px] font-mono font-bold uppercase">
                    <Sparkle size={13} weight="fill" /> Music Practice Journal · Evidence-Based
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold capitalize">{report.instrument} Lesson Recap</h1>
                  <p className="text-xs text-white/90 flex flex-wrap items-center gap-3">
                    <span>Teacher: <strong>{report.teacher_name}</strong></span>
                    <span className="inline-flex items-center gap-1"><Clock size={13} /> {report.duration_mins} min</span>
                    <span>{new Date(report.lesson_date).toLocaleDateString()}</span>
                  </p>
                </div>
                <StatusPill status={report.status} />
              </div>

              <div className="p-7 space-y-6">
                {savedMsg && <div className="rounded-2xl bg-[#E6FBF8] border border-[#A7ECE3] px-4 py-2.5 text-sm font-bold text-[#0E6E63] flex items-center gap-2"><CheckCircle size={18} weight="fill" /> {savedMsg}</div>}

                <div className="space-y-3">
                  <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#5030AD] flex items-center gap-1.5">
                    <MusicNotes size={17} /> Verified chords covered ({report.chords_covered.length})
                  </h2>
                  {report.chords_covered.length === 0 ? (
                    <p className="text-sm text-[#786F8C]">No chord events were logged in this session.</p>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      {report.chords_covered.map((sym) => (
                        <div key={sym} className="rounded-2xl border border-[#DFD5FF] bg-[#FFF9F1] p-2.5 shadow-2xs">
                          <ChordDiagram chordSymbol={sym} instrument={report.instrument === "ukulele" ? "ukulele" : "guitar"} dark={false} size="sm" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#F4ECE1] text-sm">
                  <div><h3 className="font-display font-bold text-[#29243A] mb-2">Topics learned</h3><ul className="list-disc list-inside space-y-1 text-[#584F6E]">{report.topics_covered.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
                  <div><h3 className="font-display font-bold text-[#29243A] mb-2">Music theory</h3><ul className="list-disc list-inside space-y-1 text-[#584F6E]">{report.theory_concepts.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
                  <div><h3 className="font-display font-bold text-[#29243A] mb-2">Techniques & drills</h3><ul className="list-disc list-inside space-y-1 text-[#584F6E]">{[...report.techniques, ...report.exercises_completed].map((t, i) => <li key={i}>{t}</li>)}</ul></div>
                  <div><h3 className="font-display font-bold text-[#29243A] mb-2">Focus next</h3><ul className="list-disc list-inside space-y-1 text-[#584F6E]">{report.areas_to_improve.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
                </div>
              </div>
            </section>

            {/* Interactive Practice Checklist */}
            <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-[#29243A] flex items-center gap-2"><Notebook size={21} className="text-[#FF7185]" weight="duotone" /> Practice Checklist</h2>
                <div className="flex items-center gap-2">
                  <ColorBadge variant="yellow" className="font-mono">{checklistPct}% done</ColorBadge>
                  <ColorBadge variant="turquoise" className="font-mono">{report.recommended_practice_mins}m / day</ColorBadge>
                </div>
              </div>
              <div className="h-2.5 rounded-full bg-[#F2EDFF] overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-[#42D6C3] to-[#7954E8] transition-all duration-500" style={{ width: `${checklistPct}%` }} />
              </div>
              <div className="space-y-2.5">
                {report.homework_plan.map((item, i) => {
                  const done = checkedTasks.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleTask(i)}
                      className={`w-full text-left rounded-2xl border p-4 flex items-start justify-between gap-4 transition cursor-pointer ${
                        done ? "bg-[#E6FBF8] border-[#42D6C3]" : "bg-[#FFF9F1]/60 border-[#EDE3D5] hover:border-[#7954E8]"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <CheckCircle size={20} weight={done ? "fill" : "regular"} className={done ? "text-[#0F9D8C] shrink-0 mt-0.5" : "text-[#B7AED0] shrink-0 mt-0.5"} />
                        <div>
                          <div className={`font-bold text-sm ${done ? "line-through text-[#0E6E63]" : "text-[#29243A]"}`}>{item.title}</div>
                          <p className="text-xs text-[#584F6E] mt-0.5">{item.detail}</p>
                        </div>
                      </div>
                      <ColorBadge variant="purple" className="font-mono shrink-0">{item.minutes} min</ColorBadge>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Teacher Notes */}
            <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#29243A]">Teacher comments & next lesson</h2>
              {canEdit ? (
                <div className="space-y-4">
                  <textarea rows={3} value={comments} onChange={(e) => setComments(e.target.value)} className="w-full rounded-2xl border border-[#DFD5FF] px-4 py-2.5 text-sm" />
                  <input value={nextLesson} onChange={(e) => setNextLesson(e.target.value)} placeholder="Suggested next lesson focus" className="w-full rounded-2xl border border-[#DFD5FF] px-4 py-2.5 text-sm" />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={saving} onClick={() => saveReport(false)} className="px-5 py-2.5 rounded-full border border-[#DFD5FF] text-sm font-bold text-[#5030AD] cursor-pointer">Save draft</button>
                    <button type="button" disabled={saving} onClick={() => saveReport(true)} className="px-6 py-2.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-sm font-bold cursor-pointer">
                      {report.status === "approved_shared" ? "Update shared journal" : "Approve & share with student"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-sm text-[#584F6E]">
                  <p>{report.teacher_comments}</p>
                  <p className="text-xs text-[#786F8C] pt-2 border-t border-[#F4ECE1]"><strong>Next lesson:</strong> {report.suggested_next_lesson}</p>
                </div>
              )}
            </section>

            {/* Flashcards & Quiz */}
            {(report.flashcards.length > 0 || report.quiz.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {report.flashcards.length > 0 && (
                  <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-3">
                    <h3 className="font-display font-extrabold text-[#29243A]">Flashcards (tap to flip)</h3>
                    <div className="space-y-2">
                      {report.flashcards.map((fc, idx) => {
                        const open = revealedCards.has(idx);
                        return (
                          <button key={idx} type="button" onClick={() => setRevealedCards((p) => { const n = new Set(p); if (n.has(idx)) n.delete(idx); else n.add(idx); return n; })} className={`w-full text-left rounded-2xl border p-4 text-sm transition cursor-pointer ${open ? "bg-[#F2EDFF] border-[#7954E8] text-[#5030AD]" : "bg-[#FFF9F1] border-[#EDE3D5] text-[#29243A]"}`}>
                            <div className="text-[10px] font-mono font-bold uppercase text-[#786F8C] mb-1">{open ? "Answer" : "Tap to flip"}</div>
                            <div className="font-bold">{open ? fc.back : fc.front}</div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
                {report.quiz.length > 0 && (
                  <section className="rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-6 space-y-4">
                    <h3 className="font-display font-extrabold text-[#29243A]">Quick Theory Quiz</h3>
                    {report.quiz.map((q, qi) => (
                      <div key={qi} className="space-y-2 text-sm">
                        <div className="font-bold text-[#29243A]">{q.question}</div>
                        <div className="grid grid-cols-2 gap-2">
                          {q.options.map((opt, oi) => {
                            const picked = quizAnswers[qi];
                            const isCorrect = picked === oi && oi === q.answerIndex;
                            const isWrong = picked === oi && oi !== q.answerIndex;
                            return (
                              <button key={oi} type="button" onClick={() => setQuizAnswers((p) => ({ ...p, [qi]: oi }))} className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${isCorrect ? "bg-[#42D6C3] text-[#142F2C] border-[#42D6C3]" : isWrong ? "bg-[#FFF0F2] text-[#C82A46] border-[#FF7185]" : "bg-white text-[#584F6E] border-[#EDE3D5]"}`}>
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
