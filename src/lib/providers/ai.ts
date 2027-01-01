import { getDb, newId } from "@/lib/db/client";

export interface LessonEvidence {
  roomId: string;
  instrument: string;
  durationMins: number;
  teacherName: string;
  lessonTitle: string;
  lessonDate: string;
  chords: { chord_symbol: string; source: string; confidence: number; timestamp_sec: number; notes: string[] }[];
  notes: string[];
  bookmarks: { label: string; timestamp_sec: number; chord_symbol: string | null }[];
  teacherNotes: string;
  chatHighlights: string[];
}

export interface GeneratedLessonReport {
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
  generation_source: "evidence_engine" | "openai" | "gemini";
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export async function generateLessonReport(
  evidence: LessonEvidence
): Promise<GeneratedLessonReport> {
  // Unique chords STRICTLY derived from actual logged chord events (never hallucinated!)
  const uniqueChords: string[] = [];
  for (const c of evidence.chords) {
    if (!uniqueChords.includes(c.chord_symbol)) uniqueChords.push(c.chord_symbol);
  }
  const uniqueNotes = Array.from(new Set(evidence.notes)).slice(0, 16);

  const avgConf = evidence.chords.length
    ? Math.round(
        (evidence.chords.reduce((a, b) => a + b.confidence, 0) / evidence.chords.length) *
          100
      )
    : null;

  // External AI hook (optional — uses strictly grounded evidence prompt)
  if (process.env.AI_PROVIDER === "openai" && process.env.OPENAI_API_KEY) {
    // Cleanly extensible; falls back safely to deterministic engine if call fails
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are a music lesson summarizer. ONLY cite chords, notes, and topics explicitly present in the provided lesson evidence JSON. Never invent chords or claim unverified exercises. Return JSON with keys: topics_covered, theory_concepts, techniques, exercises_completed, areas_to_improve, homework_plan ([{title,minutes,detail}]), recommended_practice_mins, suggested_next_lesson, flashcards ([{front,back}]), quiz ([{question,options,answerIndex}]).",
            },
            { role: "user", content: JSON.stringify(evidence) },
          ],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const content = data.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content) as Partial<GeneratedLessonReport>;
          return {
            topics_covered: parsed.topics_covered || [],
            theory_concepts: parsed.theory_concepts || [],
            chords_covered: uniqueChords,
            notes_practised: uniqueNotes,
            techniques: parsed.techniques || [],
            exercises_completed: parsed.exercises_completed || [],
            teacher_comments: evidence.teacherNotes || "",
            areas_to_improve: parsed.areas_to_improve || [],
            homework_plan: parsed.homework_plan || [],
            recommended_practice_mins: parsed.recommended_practice_mins || 20,
            suggested_next_lesson: parsed.suggested_next_lesson || "",
            flashcards: parsed.flashcards || [],
            quiz: parsed.quiz || [],
            chapters: evidence.bookmarks.map((b) => ({
              time: formatClock(b.timestamp_sec),
              label: b.chord_symbol ? `${b.label} (${b.chord_symbol})` : b.label,
            })),
            generation_source: "openai",
          };
        }
      }
    } catch (err) {
      console.warn("[ai] OpenAI fallback to evidence_engine:", err);
    }
  }

  // Deterministic, 100% evidence-grounded summary builder
  const topics: string[] = [evidence.lessonTitle];
  if (uniqueChords.length > 0) {
    topics.push(
      `Real-time chord work (${uniqueChords.join(", ")}) captured across ${evidence.chords.length} verified event${evidence.chords.length === 1 ? "" : "s"}`
    );
  }
  if (evidence.bookmarks.length > 0) {
    topics.push(`Marked focus moments: ${evidence.bookmarks.map((b) => b.label).join(", ")}`);
  }

  const theory: string[] = [];
  if (uniqueChords.length >= 2) {
    theory.push(`Chord transitions & harmonic relationship between ${uniqueChords.slice(0, 6).join(" → ")}`);
  } else if (uniqueChords.length === 1) {
    theory.push(`Chord construction & tone clarity for ${uniqueChords[0]}`);
  } else {
    theory.push("No chord events were logged in this session — add key theory concepts during teacher review.");
  }
  if (uniqueNotes.length > 0) {
    theory.push(`Pitch set detected in session: ${uniqueNotes.slice(0, 10).join(", ")}`);
  }

  const techniques: string[] = [];
  if (evidence.instrument === "guitar" || evidence.instrument === "ukulele") {
    techniques.push(
      uniqueChords.length > 0
        ? "Clean fretting pressure and finger placement across logged chord shapes"
        : "Right-hand rhythm consistency and open-string control"
    );
  } else if (evidence.instrument === "piano") {
    techniques.push(
      uniqueChords.length > 0
        ? "Balanced voicing weight and smooth hand transitions between logged chords"
        : "Relaxed wrist posture and even key articulation"
    );
  } else {
    techniques.push("Tone consistency, intonation check, and steady subdivision");
  }

  const exercisesCompleted: string[] = [];
  if (evidence.chords.length >= 2) {
    exercisesCompleted.push(
      `Logged ${evidence.chords.length} chord events (${avgConf !== null ? `avg confidence ${avgConf}%` : "manual"})`
    );
  }
  if (evidence.bookmarks.length > 0) {
    exercisesCompleted.push(`Reviewed ${evidence.bookmarks.length} bookmarked lesson bar(s)`);
  }
  if (exercisesCompleted.length === 0) {
    exercisesCompleted.push("Live coaching session completed (add specific exercises before sharing).");
  }

  const homeworkPlan: { title: string; minutes: number; detail: string }[] = [];
  if (uniqueChords.length > 0) {
    homeworkPlan.push({
      title: `Individual Chord Clarity (${uniqueChords.slice(0, 4).join(", ")})`,
      minutes: 5,
      detail: `Play each chord logged in class (${uniqueChords.slice(0, 4).join(", ")}) slowly and verify every note rings cleanly.`,
    });
    if (uniqueChords.length >= 2) {
      homeworkPlan.push({
        title: `Transition Loop: ${uniqueChords[0]} → ${uniqueChords[1]}`,
        minutes: 10,
        detail: `Switch continuously between ${uniqueChords.slice(0, 4).join(" → ")} with the classroom metronome at a slow, even BPM before increasing tempo.`,
      });
    }
  } else {
    homeworkPlan.push({
      title: "Session Review Warmup",
      minutes: 10,
      detail: "Review the topics demonstrated in class with a metronome and prepare one question for your next session.",
    });
  }
  homeworkPlan.push({
    title: "Record a 60-Second Practice Check",
    minutes: 5,
    detail: "Upload a short practice clip in your student dashboard so your teacher can give targeted feedback.",
  });

  const flashcards = uniqueChords.slice(0, 5).map((sym) => {
    const sample = evidence.chords.find((c) => c.chord_symbol === sym);
    return {
      front: `Chord tones for ${sym} (${evidence.instrument})`,
      back: sample?.notes.length
        ? sample.notes.join(" · ")
        : `Logged in lesson via ${sample?.source || "teacher"}`,
    };
  });

  const quiz: { question: string; options: string[]; answerIndex: number }[] = [];
  if (uniqueChords.length >= 1) {
    const first = uniqueChords[0];
    const sample = evidence.chords.find((c) => c.chord_symbol === first);
    const notesStr = sample?.notes.slice(0, 3).join(", ") || first;
    quiz.push({
      question: `Which logged chord from your session included the notes ${notesStr}?`,
      options: Array.from(new Set([first, "F#dim", "Bbsus2", "Abaug"])).slice(0, 4),
      answerIndex: 0,
    });
  }
  if (uniqueChords.length >= 2) {
    quiz.push({
      question: "How many distinct chord symbols were verified during this lesson?",
      options: [
        String(uniqueChords.length),
        String(uniqueChords.length + 2),
        String(Math.max(1, uniqueChords.length - 1)),
        String(uniqueChords.length + 4),
      ],
      answerIndex: 0,
    });
  }

  const chapters: { time: string; label: string }[] = [];
  for (const bm of evidence.bookmarks) {
    chapters.push({
      time: formatClock(bm.timestamp_sec),
      label: bm.chord_symbol ? `${bm.label} (${bm.chord_symbol})` : bm.label,
    });
  }
  if (chapters.length === 0) {
    for (const ev of evidence.chords.slice(0, 6)) {
      chapters.push({
        time: formatClock(ev.timestamp_sec),
        label: `Chord: ${ev.chord_symbol} (${ev.source})`,
      });
    }
  }

  const recMins = homeworkPlan.reduce((sum, h) => sum + h.minutes, 0);

  return {
    topics_covered: topics,
    theory_concepts: theory,
    chords_covered: uniqueChords,
    notes_practised: uniqueNotes,
    techniques,
    exercises_completed: exercisesCompleted,
    teacher_comments:
      evidence.teacherNotes ||
      `Session conducted by ${evidence.teacherName}. Teacher: review and add personal coaching notes before sharing.`,
    areas_to_improve:
      uniqueChords.length >= 2
        ? [
            `Keep transitions smooth between ${uniqueChords[0]} and ${uniqueChords[1]} without pausing the pulse.`,
          ]
        : ["Confirm specific posture or rhythmic focus points during teacher review."],
    homework_plan: homeworkPlan,
    recommended_practice_mins: recMins,
    suggested_next_lesson:
      uniqueChords.length > 0
        ? `Build on ${uniqueChords.slice(0, 4).join(", ")} with higher BPM control and song application.`
        : "Expand core technique and capture live chord events in the next session.",
    flashcards,
    quiz,
    chapters,
    generation_source: "evidence_engine",
  };
}

export function createHomeworkFromApprovedSummary(summaryId: string): void {
  const db = getDb();
  const sum = db
    .prepare("SELECT * FROM lesson_summaries WHERE id = ?")
    .get(summaryId) as Record<string, unknown> | undefined;
  if (!sum || !sum.student_id) return;

  const existing = db
    .prepare("SELECT id FROM homework_assignments WHERE summary_id = ?")
    .get(summaryId);
  if (existing) return;

  const plan = JSON.parse(String(sum.homework_plan || "[]")) as {
    title: string;
    minutes: number;
    detail: string;
  }[];
  const chords = JSON.parse(String(sum.chords_covered || "[]")) as string[];
  const instructions = plan.map((p) => `${p.title} (${p.minutes}m): ${p.detail}`).join("\n");
  const due = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  db.prepare(`
    INSERT INTO homework_assignments (
      id, summary_id, teacher_id, student_id, title, instructions,
      target_bpm, target_chords, recommended_mins, due_date, status
    ) VALUES (?, ?, ?, ?, ?, ?, 72, ?, ?, ?, 'assigned')
  `).run(
    newId("hw"),
    summaryId,
    String(sum.teacher_id),
    String(sum.student_id),
    chords.length > 0 ? `Practice: ${chords.slice(0, 4).join(" → ")}` : "Lesson Practice Plan",
    instructions || "Complete your lesson practice plan and submit a 60-second recording.",
    JSON.stringify(chords),
    Number(sum.recommended_practice_mins || 20),
    due
  );
}
