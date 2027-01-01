import { NextResponse } from "next/server";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/security/audit";
import { dispatchNotification } from "@/lib/providers/notifications";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(req, ["admin"]);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const app = db
    .prepare("SELECT * FROM teacher_applications WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "review_documents") {
    db.prepare(
      "UPDATE teacher_applications SET status = 'documents_under_review', admin_notes = COALESCE(?, admin_notes), reviewed_by = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(body.notes ? String(body.notes) : null, auth.user.id, id);

    if (body.verifyDocument) {
      db.prepare(
        "UPDATE teacher_qualifications SET verified_status = 'verified', verified_by = ?, verified_at = datetime('now') WHERE application_id = ?"
      ).run(auth.user.id, id);
    }
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "teacher.documents_reviewed",
      entityType: "teacher_application",
      entityId: id,
    });
  } else if (action === "schedule_interview") {
    const startUtc = String(body.scheduledStartUtc || new Date(Date.now() + 24 * 3600_000).toISOString());
    const roomId = newId("room_int");
    const existingInt = db.prepare("SELECT id FROM teacher_interviews WHERE application_id = ?").get(id) as { id: string } | undefined;
    if (existingInt) {
      db.prepare("UPDATE teacher_interviews SET scheduled_start_utc = ?, status = 'scheduled', interviewer_id = ? WHERE id = ?").run(
        startUtc,
        auth.user.id,
        existingInt.id
      );
    } else {
      db.prepare(`
        INSERT INTO teacher_interviews (id, application_id, interviewer_id, room_id, scheduled_start_utc, duration_mins, status)
        VALUES (?, ?, ?, ?, ?, 30, 'scheduled')
      `).run(newId("int"), id, auth.user.id, roomId, startUtc);
    }
    db.prepare("UPDATE teacher_applications SET status = 'interview_scheduled', updated_at = datetime('now') WHERE id = ?").run(id);

    dispatchNotification({
      userId: String(app.user_id),
      category: "application",
      title: "Teaching audition interview scheduled",
      body: `Your live video audition is scheduled for ${new Date(startUtc).toUTCString()}.`,
      linkUrl: "/apply-teacher",
    }).catch(() => {});

    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "interview.scheduled",
      entityType: "teacher_application",
      entityId: id,
      metadata: { startUtc },
    });
  } else if (action === "submit_evaluation") {
    const scores = {
      instrument: Math.min(5, Math.max(1, Number(body.score_instrument_proficiency || 4))),
      teaching: Math.min(5, Math.max(1, Number(body.score_teaching_ability || 4))),
      comm: Math.min(5, Math.max(1, Number(body.score_communication || 4))),
      knowledge: Math.min(5, Math.max(1, Number(body.score_musical_knowledge || 4))),
      prof: Math.min(5, Math.max(1, Number(body.score_professionalism || 4))),
      tech: Math.min(5, Math.max(1, Number(body.score_technical_readiness || 4))),
    };
    const rec = ["approve", "reject", "resubmission_requested"].includes(String(body.recommendation))
      ? String(body.recommendation)
      : "approve";
    const notes = String(body.overall_notes || "");

    const existingInt = db.prepare("SELECT id FROM teacher_interviews WHERE application_id = ?").get(id) as { id: string } | undefined;
    if (existingInt) {
      db.prepare(`
        UPDATE teacher_interviews
        SET status = 'completed',
            score_instrument_proficiency = ?,
            score_teaching_ability = ?,
            score_communication = ?,
            score_musical_knowledge = ?,
            score_professionalism = ?,
            score_technical_readiness = ?,
            overall_notes = ?,
            recommendation = ?,
            completed_at = datetime('now')
        WHERE id = ?
      `).run(scores.instrument, scores.teaching, scores.comm, scores.knowledge, scores.prof, scores.tech, notes, rec, existingInt.id);
    } else {
      db.prepare(`
        INSERT INTO teacher_interviews (
          id, application_id, interviewer_id, room_id, scheduled_start_utc, status,
          score_instrument_proficiency, score_teaching_ability, score_communication,
          score_musical_knowledge, score_professionalism, score_technical_readiness,
          overall_notes, recommendation, completed_at
        ) VALUES (?, ?, ?, ?, datetime('now'), 'completed', ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      `).run(newId("int"), id, auth.user.id, newId("room_int"), scores.instrument, scores.teaching, scores.comm, scores.knowledge, scores.prof, scores.tech, notes, rec);
    }

    db.prepare("UPDATE teacher_applications SET status = 'interview_completed', updated_at = datetime('now') WHERE id = ?").run(id);
    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "interview.evaluated",
      entityType: "teacher_application",
      entityId: id,
      metadata: { scores, recommendation: rec },
    });
  } else if (action === "approve") {
    const teacherUserId = String(app.user_id);
    const slugBase = String(app.full_name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const slug = `${slugBase}-${teacherUserId.slice(-4)}`;

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "UPDATE teacher_applications SET status = 'approved', decision_reason = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(String(body.reason || "Passed audition and credential verification"), auth.user.id, id);

      db.prepare("UPDATE users SET role = 'teacher', updated_at = datetime('now') WHERE id = ?").run(teacherUserId);

      const rateCents = Number(app.expected_hourly_rate_cents || 4500);
      db.prepare(`
        INSERT INTO teacher_profiles (
          user_id, slug, headline, bio, country_code, timezone, intro_video_url,
          instruments, genres, languages, experience_years, teaching_format,
          currency, hourly_rate_cents, demo_price_cents, max_group_size,
          is_verified, is_published
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 8, 1, 1)
        ON CONFLICT(user_id) DO UPDATE SET is_verified = 1, is_published = 1, updated_at = datetime('now')
      `).run(
        teacherUserId,
        slug,
        `Verified ${JSON.parse(String(app.instruments || '["music"]'))[0]} educator`,
        String(app.bio || ""),
        String(app.country_code || "US"),
        String(app.timezone || "UTC"),
        app.intro_video_url ? String(app.intro_video_url) : null,
        String(app.instruments || '["guitar"]'),
        String(app.genres || '["Pop"]'),
        String(app.languages || '["en"]'),
        Number(app.experience_years || 3),
        String(app.preferred_format || "both"),
        String(app.currency || "USD"),
        rateCents,
        Math.max(1000, Math.round(rateCents * 0.3))
      );

      // Default availability Mon-Fri
      for (const dow of [1, 2, 3, 4, 5]) {
        db.prepare(`
          INSERT OR IGNORE INTO teacher_availability (id, teacher_id, day_of_week, start_time_local, end_time_local, timezone, slot_duration_mins)
          VALUES (?, ?, ?, '10:00', '19:00', ?, 60)
        `).run(`avl_${teacherUserId}_${dow}`, teacherUserId, dow, String(app.timezone || "UTC"));
      }

      db.prepare("UPDATE teacher_qualifications SET verified_status = 'verified', verified_by = ?, verified_at = datetime('now') WHERE application_id = ?").run(
        auth.user.id,
        id
      );
      db.prepare(`
        INSERT INTO teacher_verification_records (id, teacher_user_id, verification_type, status, verified_by, notes)
        VALUES (?, ?, 'audition', 'verified', ?, ?)
      `).run(newId("ver"), teacherUserId, auth.user.id, String(body.reason || "Approved after live audition"));

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    dispatchNotification({
      userId: teacherUserId,
      category: "application",
      title: "Congratulations — your teacher profile is live!",
      body: "You passed the audition and are now published in the public teacher marketplace.",
      linkUrl: "/teacher",
    }).catch(() => {});

    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: "teacher.approved",
      entityType: "teacher_application",
      entityId: id,
      metadata: { teacherUserId, slug },
    });
  } else if (action === "reject" || action === "request_resubmission") {
    const newStatus = action === "reject" ? "rejected" : "resubmission_requested";
    db.prepare(
      "UPDATE teacher_applications SET status = ?, decision_reason = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(newStatus, String(body.reason || "See reviewer feedback"), auth.user.id, id);

    dispatchNotification({
      userId: String(app.user_id),
      category: "application",
      title:
        action === "reject"
          ? "Update on your teacher application"
          : "Resubmission requested for your application",
      body: String(body.reason || "Please check your application status page for details."),
      linkUrl: "/apply-teacher",
    }).catch(() => {});

    logAudit({
      actorId: auth.user.id,
      actorRole: "admin",
      action: `teacher.${newStatus}`,
      entityType: "teacher_application",
      entityId: id,
      metadata: { reason: body.reason },
    });
  } else {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    application: db.prepare("SELECT * FROM teacher_applications WHERE id = ?").get(id),
  });
}
