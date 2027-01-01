import { NextResponse } from "next/server";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { publishRoomEvent } from "@/lib/realtime/bus";
import { generateLessonReport } from "@/lib/providers/ai";
import { dispatchNotification } from "@/lib/providers/notifications";
import { safeJsonParse } from "@/lib/utils";
import { resolveRoomContext } from "@/lib/services/room";

export async function POST(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const { roomId } = await context.params;
  const ctx = resolveRoomContext(roomId);
  if (!ctx) return NextResponse.json({ error: "Room not found" }, { status: 404 });

  const db = getDb();
  const isHost = auth.user.id === ctx.teacherId || auth.user.role === "admin";
  const partRow = db
    .prepare("SELECT admission_status, is_muted_by_host FROM class_participants WHERE room_id = ? AND user_id = ?")
    .get(roomId, auth.user.id) as
    | { admission_status: string; is_muted_by_host: number }
    | undefined;

  const isAuthorized =
    isHost ||
    auth.user.id === ctx.studentId ||
    Boolean(partRow && partRow.admission_status !== "removed");

  if (!isAuthorized) {
    return NextResponse.json(
      { error: "Not authorized to send events in this classroom" },
      { status: 403 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const type = String(body.type || "");

  // Allow WebRTC signaling messages strictly between admitted participants (or waiting participant rtc_join)
  if (
    type === "rtc_join" ||
    type === "rtc_offer" ||
    type === "rtc_answer" ||
    type === "rtc_ice" ||
    type === "rtc_leave" ||
    type === "rtc_peer_state"
  ) {
    const toUserId = body.toUserId ? String(body.toUserId) : undefined;
    if (partRow?.admission_status === "waiting" && type !== "rtc_join" && !isHost) {
      return NextResponse.json({ error: "Waiting for host admission" }, { status: 403 });
    }
    publishRoomEvent({
      type,
      roomId,
      toUserId,
      fromUserId: auth.user.id,
      payload: {
        ...(typeof body.payload === "object" && body.payload !== null ? (body.payload as Record<string, unknown>) : {}),
        fromUserId: auth.user.id,
        fromName: auth.user.full_name,
        fromRole: isHost ? "host" : "student",
      },
    });
    return NextResponse.json({ ok: true });
  }

  if (partRow?.admission_status === "waiting" && !isHost) {
    return NextResponse.json({ error: "Waiting for host admission" }, { status: 403 });
  }

  if (type === "chord") {
    const chordSymbol = String(body.chordSymbol || "").trim();
    const rootNote = String(body.rootNote || chordSymbol.charAt(0) || "C");
    const quality = String(body.quality || "maj");
    const instrument = String(body.instrument || ctx.instrument);
    const notes = Array.isArray(body.notes) ? body.notes.map(String) : [];
    const midiNotes = Array.isArray(body.midiNotes) ? body.midiNotes.map(Number) : [];
    const confidence = Math.max(0, Math.min(1, Number(body.confidence ?? 1)));
    const source = ["midi", "audio_ai", "manual", "override"].includes(String(body.source))
      ? String(body.source)
      : "manual";
    const barNumber = body.barNumber ? Number(body.barNumber) : null;
    const timestampSec = Math.max(0, Number(body.timestampSec || 0));
    const isOverride = Boolean(body.isOverride || source === "override");

    if (source === "audio_ai" && confidence < 0.62) {
      return NextResponse.json({ ignored: true, reason: "Confidence below threshold (0.62)" });
    }
    if (!chordSymbol) {
      return NextResponse.json({ error: "chordSymbol required" }, { status: 400 });
    }

    const chordId = newId("chd");
    db.prepare(`
      INSERT INTO chord_events (
        id, room_id, teacher_id, chord_symbol, root_note, quality, instrument,
        notes_json, confidence, source, bar_number, timestamp_sec, is_override
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      chordId,
      roomId,
      auth.user.id,
      chordSymbol,
      rootNote,
      quality,
      instrument,
      JSON.stringify(notes),
      confidence,
      source,
      barNumber,
      timestampSec,
      isOverride ? 1 : 0
    );

    const insertNote = db.prepare(`
      INSERT INTO detected_musical_notes (id, room_id, chord_event_id, midi_note, note_name, frequency_hz, velocity, confidence, source)
      VALUES (?, ?, ?, ?, ?, ?, 84, ?, ?)
    `);
    midiNotes.slice(0, 8).forEach((m, i) => {
      if (Number.isFinite(m) && m >= 0 && m <= 127) {
        const hz = Number((440 * Math.pow(2, (m - 69) / 12)).toFixed(2));
        insertNote.run(newId("nt"), roomId, chordId, m, notes[i] || `MIDI${m}`, hz, confidence, source);
      }
    });

    const eventPayload = {
      id: chordId,
      room_id: roomId,
      chord_symbol: chordSymbol,
      root_note: rootNote,
      quality,
      instrument,
      notes,
      midiNotes,
      confidence,
      source,
      bar_number: barNumber,
      timestamp_sec: timestampSec,
      is_override: isOverride ? 1 : 0,
      created_at: new Date().toISOString(),
    };
    publishRoomEvent({ type: "chord", roomId, fromUserId: auth.user.id, payload: eventPayload });
    return NextResponse.json({ chord: eventPayload }, { status: 201 });
  }

  if (type === "chat") {
    const text = String(body.body || "").trim().slice(0, 800);
    if (!text) return NextResponse.json({ error: "Empty message" }, { status: 400 });
    const id = newId("msg");
    db.prepare(`
      INSERT INTO classroom_messages (id, room_id, sender_id, sender_name, sender_role, body)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, roomId, auth.user.id, auth.user.full_name, auth.user.role, text);
    const msg = db.prepare("SELECT * FROM classroom_messages WHERE id = ?").get(id);
    publishRoomEvent({ type: "chat", roomId, fromUserId: auth.user.id, payload: msg });
    return NextResponse.json({ message: msg }, { status: 201 });
  }

  if (type === "hand_raise") {
    const raised = Boolean(body.raised);
    db.prepare("UPDATE class_participants SET hand_raised = ? WHERE room_id = ? AND user_id = ?").run(
      raised ? 1 : 0,
      roomId,
      auth.user.id
    );
    publishRoomEvent({
      type: "hand_raise",
      roomId,
      fromUserId: auth.user.id,
      payload: { userId: auth.user.id, userName: auth.user.full_name, raised },
    });
    return NextResponse.json({ ok: true, raised });
  }

  if (type === "host_control") {
    if (!isHost) return NextResponse.json({ error: "Host permission required" }, { status: 403 });
    const targetUserId = String(body.targetUserId || "");
    const action = String(body.action || "");
    if (action === "admit") {
      db.prepare("UPDATE class_participants SET admission_status = 'admitted' WHERE room_id = ? AND user_id = ?").run(roomId, targetUserId);
      db.prepare(`
        INSERT INTO class_attendance (id, room_id, user_id, first_joined_at, last_seen_at, status)
        VALUES (?, ?, ?, datetime('now'), datetime('now'), 'present')
        ON CONFLICT(room_id, user_id) DO UPDATE SET last_seen_at = datetime('now')
      `).run(newId("att"), roomId, targetUserId);
    } else if (action === "waiting") {
      db.prepare("UPDATE class_participants SET admission_status = 'waiting' WHERE room_id = ? AND user_id = ?").run(roomId, targetUserId);
    } else if (action === "remove") {
      db.prepare("UPDATE class_participants SET admission_status = 'removed' WHERE room_id = ? AND user_id = ?").run(roomId, targetUserId);
    } else if (action === "mute") {
      db.prepare("UPDATE class_participants SET is_muted_by_host = 1 WHERE room_id = ? AND user_id = ?").run(roomId, targetUserId);
    } else if (action === "unmute") {
      db.prepare("UPDATE class_participants SET is_muted_by_host = 0 WHERE room_id = ? AND user_id = ?").run(roomId, targetUserId);
    } else if (action === "lower_hand") {
      db.prepare("UPDATE class_participants SET hand_raised = 0 WHERE room_id = ? AND user_id = ?").run(roomId, targetUserId);
    }
    const participants = db
      .prepare(
        `SELECT cp.*, u.full_name, u.role as user_role, u.country_code, u.timezone
         FROM class_participants cp JOIN users u ON u.id = cp.user_id WHERE cp.room_id = ?`
      )
      .all(roomId);
    publishRoomEvent({
      type: "participant",
      roomId,
      fromUserId: auth.user.id,
      payload: { participants, targetUserId, action },
    });
    return NextResponse.json({ ok: true, participants });
  }

  if (type === "whiteboard") {
    const stroke = body.stroke;
    if (!stroke) return NextResponse.json({ error: "stroke required" }, { status: 400 });
    db.prepare("INSERT INTO whiteboard_strokes (id, room_id, user_id, stroke_json) VALUES (?, ?, ?, ?)").run(
      newId("stk"),
      roomId,
      auth.user.id,
      JSON.stringify(stroke)
    );
    publishRoomEvent({ type: "whiteboard", roomId, fromUserId: auth.user.id, payload: stroke });
    return NextResponse.json({ ok: true });
  }

  if (type === "whiteboard_clear") {
    db.prepare("DELETE FROM whiteboard_strokes WHERE room_id = ?").run(roomId);
    publishRoomEvent({ type: "whiteboard_clear", roomId, fromUserId: auth.user.id, payload: {} });
    return NextResponse.json({ ok: true });
  }

  if (type === "bookmark") {
    const label = String(body.label || "Key moment").slice(0, 120);
    const ts = Math.max(0, Number(body.timestampSec || 0));
    const chordSymbol = body.chordSymbol ? String(body.chordSymbol) : null;
    const id = newId("bmk");
    db.prepare(`
      INSERT INTO lesson_bookmarks (id, room_id, created_by, label, timestamp_sec, chord_symbol)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, roomId, auth.user.id, label, ts, chordSymbol);
    const bm = db.prepare("SELECT * FROM lesson_bookmarks WHERE id = ?").get(id);
    publishRoomEvent({ type: "bookmark", roomId, fromUserId: auth.user.id, payload: bm });
    return NextResponse.json({ bookmark: bm }, { status: 201 });
  }

  if (type === "recording_consent") {
    const consented = Boolean(body.consented);
    db.prepare(`
      INSERT INTO recording_consents (room_id, user_id, consented, region_code, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(room_id, user_id) DO UPDATE SET consented = excluded.consented, updated_at = datetime('now')
    `).run(roomId, auth.user.id, consented ? 1 : 0, auth.user.country_code);
    const consents = db
      .prepare(`SELECT rc.*, u.full_name FROM recording_consents rc JOIN users u ON u.id = rc.user_id WHERE rc.room_id = ?`)
      .all(roomId);
    publishRoomEvent({ type: "recording_consent", roomId, fromUserId: auth.user.id, payload: consents });
    return NextResponse.json({ consents });
  }

  if (type === "sheet_highlight") {
    publishRoomEvent({
      type: "sheet_highlight",
      roomId,
      fromUserId: auth.user.id,
      payload: { barIndex: Number(body.barIndex || 0), noteIndex: Number(body.noteIndex || 0) },
    });
    return NextResponse.json({ ok: true });
  }

  if (type === "end_class") {
    if (!isHost) return NextResponse.json({ error: "Only the teacher/host can end the class" }, { status: 403 });
    const teacherNotes = String(body.teacherNotes || "").trim();
    const durationMins = Math.max(1, Number(body.durationMins || ctx.durationMins || 30));

    const nowIso = new Date().toISOString();
    if (ctx.bookingId) {
      db.prepare("UPDATE class_bookings SET status = 'completed', ended_at = ?, updated_at = ? WHERE id = ?").run(
        nowIso,
        nowIso,
        ctx.bookingId
      );
    } else if (ctx.groupClassId) {
      db.prepare("UPDATE group_classes SET status = 'completed' WHERE id = ?").run(ctx.groupClassId);
    }

    const chordRows = db
      .prepare("SELECT * FROM chord_events WHERE room_id = ? ORDER BY created_at ASC")
      .all(roomId) as Record<string, unknown>[];
    const noteRows = db
      .prepare("SELECT DISTINCT note_name FROM detected_musical_notes WHERE room_id = ? ORDER BY detected_at ASC LIMIT 24")
      .all(roomId) as { note_name: string }[];
    const bmRows = db
      .prepare("SELECT label, timestamp_sec, chord_symbol FROM lesson_bookmarks WHERE room_id = ? ORDER BY timestamp_sec ASC")
      .all(roomId) as { label: string; timestamp_sec: number; chord_symbol: string | null }[];
    const msgRows = db
      .prepare("SELECT body FROM classroom_messages WHERE room_id = ? ORDER BY created_at DESC LIMIT 8")
      .all(roomId) as { body: string }[];

    const generated = await generateLessonReport({
      roomId,
      instrument: ctx.instrument,
      durationMins,
      teacherName: ctx.teacherName,
      lessonTitle: ctx.title,
      lessonDate: nowIso,
      chords: chordRows.map((c) => ({
        chord_symbol: String(c.chord_symbol),
        source: String(c.source),
        confidence: Number(c.confidence),
        timestamp_sec: Number(c.timestamp_sec || 0),
        notes: safeJsonParse<string[]>(String(c.notes_json), []),
      })),
      notes: noteRows.map((n) => n.note_name),
      bookmarks: bmRows,
      teacherNotes,
      chatHighlights: msgRows.map((m) => m.body),
    });

    const existing = db.prepare("SELECT id FROM lesson_summaries WHERE room_id = ?").get(roomId) as { id: string } | undefined;
    const summaryId = existing?.id || newId("sum");
    const primaryStudentId =
      ctx.studentId ||
      (
        db
          .prepare("SELECT user_id FROM class_participants WHERE room_id = ? AND role_in_room = 'student' LIMIT 1")
          .get(roomId) as { user_id: string } | undefined
      )?.user_id ||
      null;

    db.prepare(`
      INSERT INTO lesson_summaries (
        id, room_id, booking_id, teacher_id, student_id, instrument, lesson_date, duration_mins,
        topics_covered, theory_concepts, chords_covered, notes_practised, techniques,
        exercises_completed, teacher_comments, areas_to_improve, homework_plan,
        recommended_practice_mins, suggested_next_lesson, flashcards_json, quiz_json,
        chapters_json, generation_source, status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_teacher_review', datetime('now'))
      ON CONFLICT(room_id) DO UPDATE SET
        duration_mins = excluded.duration_mins,
        topics_covered = excluded.topics_covered,
        theory_concepts = excluded.theory_concepts,
        chords_covered = excluded.chords_covered,
        notes_practised = excluded.notes_practised,
        techniques = excluded.techniques,
        exercises_completed = excluded.exercises_completed,
        teacher_comments = excluded.teacher_comments,
        areas_to_improve = excluded.areas_to_improve,
        homework_plan = excluded.homework_plan,
        recommended_practice_mins = excluded.recommended_practice_mins,
        suggested_next_lesson = excluded.suggested_next_lesson,
        flashcards_json = excluded.flashcards_json,
        quiz_json = excluded.quiz_json,
        chapters_json = excluded.chapters_json,
        generation_source = excluded.generation_source,
        updated_at = datetime('now')
    `).run(
      summaryId,
      roomId,
      ctx.bookingId,
      ctx.teacherId,
      primaryStudentId,
      ctx.instrument,
      nowIso,
      durationMins,
      JSON.stringify(generated.topics_covered),
      JSON.stringify(generated.theory_concepts),
      JSON.stringify(generated.chords_covered),
      JSON.stringify(generated.notes_practised),
      JSON.stringify(generated.techniques),
      JSON.stringify(generated.exercises_completed),
      generated.teacher_comments,
      JSON.stringify(generated.areas_to_improve),
      JSON.stringify(generated.homework_plan),
      generated.recommended_practice_mins,
      generated.suggested_next_lesson,
      JSON.stringify(generated.flashcards),
      JSON.stringify(generated.quiz),
      JSON.stringify(generated.chapters),
      generated.generation_source
    );

    if (primaryStudentId) {
      db.prepare(`
        INSERT INTO progress_records (id, student_id, recorded_on, practice_mins, chords_learned, techniques_learned, milestone_label, source)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'lesson')
      `).run(
        newId("prg"),
        primaryStudentId,
        nowIso.slice(0, 10),
        durationMins,
        JSON.stringify(generated.chords_covered),
        JSON.stringify(generated.techniques),
        `Attended ${ctx.title}`
      );
    }

    publishRoomEvent({
      type: "class_ended",
      roomId,
      fromUserId: auth.user.id,
      payload: { summaryId, reportUrl: `/classroom/${roomId}/report` },
    });

    dispatchNotification({
      userId: ctx.teacherId,
      category: "summary",
      title: "Lesson report ready for review",
      body: `Review and approve the AI summary for "${ctx.title}" before sharing with your student.`,
      linkUrl: `/classroom/${roomId}/report`,
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      summaryId,
      reportUrl: `/classroom/${roomId}/report`,
      summary: generated,
    });
  }

  return NextResponse.json({ error: `Unsupported event type: ${type}` }, { status: 400 });
}
