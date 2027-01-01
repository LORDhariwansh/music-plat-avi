import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

const OnboardingSchema = z.object({
  preferredInstruments: z.array(z.string()).min(1).max(6),
  skillLevel: z.enum(["beginner", "intermediate", "advanced"]),
  preferredGenres: z.array(z.string()).max(8),
  preferredLanguages: z.array(z.string()).min(1).max(5),
  learningGoals: z.string().max(600),
  preferredTimings: z.string().max(200),
  timezone: z.string().optional(),
  preferredCurrency: z.string().length(3).optional(),
  weeklyPracticeGoalMins: z.number().int().min(30).max(1500).optional(),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["student", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = OnboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid onboarding data" }, { status: 400 });
  }

  const db = getDb();
  const d = parsed.data;

  db.prepare(`
    INSERT INTO student_profiles (
      user_id, preferred_instruments, skill_level, preferred_genres,
      preferred_languages, learning_goals, preferred_timings, weekly_practice_goal_mins, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      preferred_instruments = excluded.preferred_instruments,
      skill_level = excluded.skill_level,
      preferred_genres = excluded.preferred_genres,
      preferred_languages = excluded.preferred_languages,
      learning_goals = excluded.learning_goals,
      preferred_timings = excluded.preferred_timings,
      weekly_practice_goal_mins = COALESCE(excluded.weekly_practice_goal_mins, student_profiles.weekly_practice_goal_mins),
      updated_at = datetime('now')
  `).run(
    auth.user.id,
    JSON.stringify(d.preferredInstruments),
    d.skillLevel,
    JSON.stringify(d.preferredGenres),
    JSON.stringify(d.preferredLanguages),
    d.learningGoals,
    d.preferredTimings,
    d.weeklyPracticeGoalMins || 180
  );

  db.prepare(`
    UPDATE users
    SET onboarding_completed = 1,
        timezone = COALESCE(?, timezone),
        preferred_currency = COALESCE(?, preferred_currency),
        preferred_locale = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    d.timezone || null,
    d.preferredCurrency?.toUpperCase() || null,
    d.preferredLanguages[0] || auth.user.preferred_locale,
    auth.user.id
  );

  return NextResponse.json({ ok: true });
}
