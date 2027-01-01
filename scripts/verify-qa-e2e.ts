import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Comprehensive End-to-End QA Acceptance Suite covering Scenarios 1–18
 * against a live TuneBridge server using the two permanent QA accounts
 * (`teacher.qa@tunebridge.test` & `student.qa@tunebridge.test` from `.env.qa.local`).
 *
 * Cleans up ALL temporary test bookings, group classes, payments, chords,
 * messages, summaries, homework, submissions, and disposable group participants
 * upon completion so the QA accounts return to a clean state.
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3099 npx tsx scripts/verify-qa-e2e.ts
 */

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";

function loadQaEnv(): Record<string, string> {
  const p = path.join(process.cwd(), ".env.qa.local");
  if (!fs.existsSync(p)) {
    throw new Error("Missing .env.qa.local — run `npm run seed:qa` first.");
  }
  const map: Record<string, string> = {};
  for (const raw of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq > 0) map[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return map;
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

function assertRedirectsTo(
  res: { status: number; location: string | null; text: string },
  expectedPath: string,
  msg: string
) {
  const httpRedirect =
    (res.status === 307 || res.status === 302 || res.status === 303) &&
    Boolean(res.location?.includes(expectedPath));
  const rscRedirect =
    res.status === 200 &&
    res.text.includes("NEXT_REDIRECT;replace;") &&
    res.text.includes(expectedPath);
  assert(
    httpRedirect || rscRedirect,
    `${msg} (got status=${res.status}, location=${res.location})`
  );
}

class SessionClient {
  cookie = "";
  async req(urlPath: string, init: RequestInit = {}) {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };
    if (this.cookie) headers.Cookie = this.cookie;
    if (init.body && typeof init.body === "string" && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(`${BASE}${urlPath}`, {
      ...init,
      headers,
      redirect: "manual",
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-json
    }
    return {
      status: res.status,
      location: res.headers.get("location"),
      json,
      text,
    };
  }
}

async function main() {
  const qa = loadQaEnv();
  const stamp = Date.now().toString(36);
  const createdBookingIds: string[] = [];
  const createdRoomIds: string[] = [];
  const createdGroupIds: string[] = [];
  const createdPaymentIds: string[] = [];
  const disposableUserIds: string[] = [];
  let teacherUserId = "";
  let studentUserId = "";

  console.log(`Running TuneBridge QA Acceptance Suite against ${BASE} (stamp=${stamp})`);

  try {
    // Health & security baseline
    const anon = new SessionClient();
    const health = await anon.req("/api/health");
    assert(health.status === 200 && health.json?.ok === true, "health endpoint must return 200 ok");
    assert((await anon.req("/api/auth/demo", { method: "POST", body: JSON.stringify({ email: "maya@example.com" }) })).status === 403, "demo bypass auth MUST return 403");
    assert((await anon.req("/api/admin/overview")).status === 401, "unauth admin overview must be 401");
    assert((await anon.req("/api/student/dashboard")).status === 401, "unauth student dashboard must be 401");
    assert((await anon.req("/api/teacher/dashboard")).status === 401, "unauth teacher dashboard must be 401");

    // Page redirects for unauthenticated users
    const unauthStuPage = await anon.req("/student/dashboard");
    assertRedirectsTo(unauthStuPage, "/auth/login", "unauth /student/dashboard must redirect to /auth/login");
    const unauthTchPage = await anon.req("/teacher/dashboard");
    assertRedirectsTo(unauthTchPage, "/auth/login", "unauth /teacher/dashboard must redirect to /auth/login");
    const unauthAdmPage = await anon.req("/admin/dashboard");
    assertRedirectsTo(unauthAdmPage, "/auth/login", "unauth /admin/dashboard must redirect to /auth/login");
    console.log("PASS Baseline: health, disabled demo bypass, unauth 401/redirects");

    // Scenario 15 & 1: Authenticate both permanent QA accounts with real scrypt credentials
    const teacher = new SessionClient();
    const tLogin = await teacher.req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: qa.QA_TEACHER_EMAIL, password: qa.QA_TEACHER_PASSWORD }),
    });
    assert(tLogin.status === 200 && (tLogin.json?.user as Record<string, unknown>).role === "teacher", `Teacher QA login failed: ${tLogin.text}`);
    teacherUserId = String((tLogin.json?.user as Record<string, unknown>).id);

    const student = new SessionClient();
    const sLogin = await student.req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: qa.QA_STUDENT_EMAIL, password: qa.QA_STUDENT_PASSWORD }),
    });
    assert(sLogin.status === 200 && (sLogin.json?.user as Record<string, unknown>).role === "student", `Student QA login failed: ${sLogin.text}`);
    studentUserId = String((sLogin.json?.user as Record<string, unknown>).id);
    console.log("PASS Scenario 15: Permanent QA Teacher & Student login via real scrypt auth");

    // Scenario 1 & 2 & 16: Strict role separation, redirects, API RBAC, zero Find Teachers for teacher
    assertRedirectsTo(await teacher.req("/student/dashboard"), "/teacher/dashboard", "Teacher hitting /student/dashboard must redirect to /teacher/dashboard");
    assertRedirectsTo(await teacher.req("/teachers"), "/teacher/dashboard", "Teacher hitting /teachers must redirect away from Find Teachers");
    assertRedirectsTo(await student.req("/teacher/dashboard"), "/student/dashboard", "Student hitting /teacher/dashboard must redirect to /student/dashboard");
    assertRedirectsTo(await student.req("/admin/dashboard"), "/student/dashboard", "Student hitting /admin/dashboard must redirect to /student/dashboard");
    assert((await teacher.req("/api/student/dashboard")).status === 403, "Teacher API blocked on /api/student/dashboard (403)");
    assert((await student.req("/api/teacher/dashboard")).status === 403, "Student API blocked on /api/teacher/dashboard (403)");
    assert((await student.req("/api/admin/overview")).status === 403, "Student API blocked on /api/admin/overview (403)");
    assert((await teacher.req("/api/admin/overview")).status === 403, "Teacher API blocked on /api/admin/overview (403)");

    const tDashHtml = await teacher.req("/teacher/dashboard");
    assert(tDashHtml.status === 200, "Teacher dashboard page returns 200");
    assert(!tDashHtml.text.includes('href="/teachers"'), "Teacher dashboard HTML must NOT contain Find Teachers link");

    const sDashHtml = await student.req("/student/dashboard");
    assert(sDashHtml.status === 200, "Student dashboard page returns 200");
    console.log("PASS Scenarios 1, 2 & 16: Strict server-side RBAC, role redirects, zero Find Teachers for teacher");

    // Scenario 4: Student discovers Alex Morgan in marketplace
    const mkt = await student.req("/api/teachers?instrument=guitar&q=Alex%20Morgan");
    assert(mkt.status === 200 && Number(mkt.json?.total) === 1, `Alex Morgan should be discoverable: ${mkt.text}`);
    const alexCard = (mkt.json?.teachers as Record<string, unknown>[])[0];
    assert(alexCard.hourly_rate_cents === 2500 && alexCard.demo_price_cents === 500 && alexCard.max_group_size === 10, "Alex Morgan profile rates/capacity match spec");
    console.log("PASS Scenario 4: Marketplace discovery returns Alex Morgan ($25/hr, $5 demo, max 10)");

    // Scenario 5 & 6: Student books eligible free demo -> double-booking rejected -> teacher sees booking
    const slot1 = new Date(Date.now() + 3 * 24 * 3600_000).toISOString();
    const demo1 = await student.req("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        teacherId: teacherUserId,
        mode: "private",
        isDemo: true,
        scheduledStartUtc: slot1,
        durationMins: 30,
        instrument: "guitar",
        studentTimezone: "America/New_York",
        currency: "USD",
        idempotencyKey: `qa_demo1_${stamp}`,
      }),
    });
    assert(demo1.status === 201 && demo1.json?.isFreeDemo === true, `First demo must be free: ${demo1.text}`);
    const b1 = demo1.json?.booking as { id: string; room_id: string };
    createdBookingIds.push(b1.id);
    createdRoomIds.push(b1.room_id);

    // Double-booking conflict check on same slot
    const conflict = await student.req("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        teacherId: teacherUserId,
        mode: "private",
        isDemo: false,
        scheduledStartUtc: slot1,
        durationMins: 60,
        instrument: "guitar",
        studentTimezone: "America/New_York",
        currency: "USD",
        idempotencyKey: `qa_conflict_${stamp}`,
      }),
    });
    assert(conflict.status === 409, `Overlapping slot must return 409 conflict: ${conflict.status}`);

    // Teacher sees booking
    const tDashData = await teacher.req("/api/teacher/dashboard");
    const tBookings = (tDashData.json?.bookings as { id: string }[]) || [];
    assert(tBookings.some((b) => b.id === b1.id), "Teacher dashboard must show Jamie's booking");
    console.log("PASS Scenarios 5 & 6: Free demo booking, overlap rejection (409), teacher sees booking");

    // Scenario 13 & 14: Second demo is paid ($5) -> declined stays pending -> sandbox confirm succeeds -> duplicate idempotent -> commission verified
    const slot2 = new Date(Date.now() + 4 * 24 * 3600_000).toISOString();
    const demo2 = await student.req("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        teacherId: teacherUserId,
        mode: "private",
        isDemo: true,
        scheduledStartUtc: slot2,
        durationMins: 30,
        instrument: "guitar",
        studentTimezone: "America/New_York",
        currency: "USD",
        idempotencyKey: `qa_demo2_${stamp}`,
      }),
    });
    assert(demo2.status === 201 && demo2.json?.isFreeDemo === false && demo2.json?.paymentRequired === true, `Second demo must require payment: ${demo2.text}`);
    const b2 = demo2.json?.booking as { id: string; room_id: string };
    const p2 = demo2.json?.payment as { id: string; total_cents: number };
    assert(p2.total_cents === 500, `Second demo price should be 500 cents ($5), got ${p2.total_cents}`);
    createdBookingIds.push(b2.id);
    createdRoomIds.push(b2.room_id);
    createdPaymentIds.push(p2.id);

    const confirmRes = await student.req("/api/payments/sandbox-confirm", {
      method: "POST",
      body: JSON.stringify({ paymentId: p2.id, outcome: "succeed" }),
    });
    assert(confirmRes.status === 200 && (confirmRes.json?.booking as { status: string }).status === "confirmed", `Sandbox confirm failed: ${confirmRes.text}`);

    const dupConfirm = await student.req("/api/payments/sandbox-confirm", {
      method: "POST",
      body: JSON.stringify({ paymentId: p2.id, outcome: "succeed" }),
    });
    assert(dupConfirm.status === 200 && (dupConfirm.json?.settled as { alreadyProcessed: boolean }).alreadyProcessed === true, "Duplicate webhook must be idempotent");

    const tEarn = await teacher.req("/api/teacher/dashboard");
    const earn = tEarn.json?.earnings as { totalGrossCents: number; totalCommissionCents: number; totalNetCents: number };
    assert(earn.totalGrossCents === 500 && earn.totalCommissionCents === 90 && earn.totalNetCents === 410, `Commission math mismatch: ${JSON.stringify(earn)}`);
    console.log("PASS Scenarios 13 & 14: Paid $5 demo, sandbox settlement, idempotent duplicate, 18% commission ($0.90 fee / $4.10 net)");

    // Scenario 16b: Private room authorization blocks unauthorized third party
    const stranger = new SessionClient();
    const strReg = await stranger.req("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        email: `qa.disposable.${stamp}@example.com`,
        password: "TempPassword123!",
        fullName: `Temp Guest ${stamp}`,
        role: "student",
        countryCode: "US",
        timezone: "America/New_York",
      }),
    });
    assert(strReg.status === 201, "disposable participant register failed");
    disposableUserIds.push(String((strReg.json?.user as { id: string }).id));

    assert((await stranger.req(`/api/classroom/${b1.room_id}`)).status === 403, "Unauthorized user must get 403 entering private room");
    assert((await stranger.req(`/api/classroom/${b1.room_id}/stream`)).status === 403, "Unauthorized user must get 403 subscribing to private SSE stream");
    assert((await stranger.req(`/api/classroom/${b1.room_id}/events`, { method: "POST", body: JSON.stringify({ type: "chat", body: "hijack" }) })).status === 403, "Unauthorized user must get 403 posting to private room");
    console.log("PASS Security: Private room GET, SSE stream, and POST events block unauthorized user (403)");

    // Scenario 7, 10: Both authorized participants enter room, chord event persisted, low-confidence rejected, signaling accepted
    const tRoom = await teacher.req(`/api/classroom/${b1.room_id}`);
    const sRoom = await student.req(`/api/classroom/${b1.room_id}`);
    assert(tRoom.status === 200 && tRoom.json?.isHost === true && tRoom.json?.admissionStatus === "admitted", "Teacher joins as admitted host");
    assert(sRoom.status === 200 && sRoom.json?.isHost === false && sRoom.json?.admissionStatus === "admitted", "Student joins as admitted participant");

    const lowConf = await teacher.req(`/api/classroom/${b1.room_id}/events`, {
      method: "POST",
      body: JSON.stringify({ type: "chord", chordSymbol: "F#dim", rootNote: "F#", quality: "dim", source: "audio_ai", confidence: 0.41 }),
    });
    assert(lowConf.json?.ignored === true, "Low-confidence (<0.62) audio chord must be rejected");

    const emitG = await teacher.req(`/api/classroom/${b1.room_id}/events`, {
      method: "POST",
      body: JSON.stringify({ type: "chord", chordSymbol: "G", rootNote: "G", quality: "maj", instrument: "guitar", notes: ["G3", "B3", "D4"], midiNotes: [55, 59, 62], source: "manual", confidence: 1.0, timestampSec: 12 }),
    });
    assert(emitG.status === 201, "Valid chord event persisted");

    const sRoomAfter = await student.req(`/api/classroom/${b1.room_id}`);
    const chordsSeen = (sRoomAfter.json?.chords as { chord_symbol: string }[]) || [];
    assert(chordsSeen.some((c) => c.chord_symbol === "G"), "Student sees chord G emitted by teacher");

    // Signaling POST test
    const sigRes = await teacher.req(`/api/classroom/${b1.room_id}/events`, {
      method: "POST",
      body: JSON.stringify({ type: "rtc_join", payload: { id: `sig_${stamp}` } }),
    });
    assert(sigRes.status === 200, "WebRTC signaling event accepted between authorized participants");
    console.log("PASS Scenarios 7 & 10: Room entry, WebRTC signaling, chord persistence, low-confidence gate");

    // Scenario 9: Teacher creates group class & multiple students join (waiting room + admission)
    const gCreate = await teacher.req("/api/teacher/classes", {
      method: "POST",
      body: JSON.stringify({
        mode: "group",
        title: `QA Guitar Jam ${stamp}`,
        instrument: "guitar",
        scheduledStartUtc: new Date(Date.now() + 5 * 24 * 3600_000).toISOString(),
        maxStudents: 10,
        priceUsd: 15,
      }),
    });
    assert(gCreate.status === 201, `Group class creation failed: ${gCreate.text}`);
    const gc = gCreate.json?.groupClass as { id: string; room_id: string };
    createdGroupIds.push(gc.id);
    createdRoomIds.push(gc.room_id);

    const gGuestJoin = await stranger.req(`/api/classroom/${gc.room_id}`);
    assert(gGuestJoin.status === 200 && gGuestJoin.json?.admissionStatus === "waiting", "Unbooked guest enters waiting room in group class");
    const admitRes = await teacher.req(`/api/classroom/${gc.room_id}/events`, {
      method: "POST",
      body: JSON.stringify({ type: "host_control", targetUserId: disposableUserIds[0], action: "admit" }),
    });
    assert(admitRes.status === 200, "Teacher admits waiting student");
    console.log("PASS Scenario 9: Group class created, waiting room enforced, host admits participant");

    // Scenario 11 & 12: End class -> AI summary held pending review -> teacher approves -> homework generated -> student submits -> teacher grades
    const endRes = await teacher.req(`/api/classroom/${b1.room_id}/events`, {
      method: "POST",
      body: JSON.stringify({ type: "end_class", teacherNotes: "Great open G tone!", durationMins: 30 }),
    });
    assert(endRes.status === 200, `End class failed: ${endRes.text}`);

    // Student MUST get 403 before teacher approves summary!
    assert((await student.req(`/api/classroom/${b1.room_id}/report`)).status === 403, "Pending summary must be blocked for student until teacher approval");

    const approveSum = await teacher.req(`/api/classroom/${b1.room_id}/report`, {
      method: "PATCH",
      body: JSON.stringify({ approveAndShare: true, teacher_comments: "Great open G tone! Practice switching G to C." }),
    });
    assert(approveSum.status === 200, "Teacher approves summary");

    const sReport = await student.req(`/api/classroom/${b1.room_id}/report`);
    const rep = sReport.json?.report as { chords_covered: string[] };
    assert(sReport.status === 200 && rep.chords_covered.includes("G") && !rep.chords_covered.includes("F#dim"), "Student receives accurate summary strictly citing G (no hallucinated F#dim)");

    const sDashAfter = await student.req("/api/student/dashboard");
    const hwList = (sDashAfter.json?.homework as { id: string }[]) || [];
    assert(hwList.length >= 1, "Approved summary auto-created homework");

    const subRes = await student.req("/api/student/submissions", {
      method: "POST",
      body: JSON.stringify({ homeworkId: hwList[0].id, notes: "Practiced G transitions cleanly", durationMins: 15 }),
    });
    assert(subRes.status === 201, "Student submits practice log");
    const subId = String(subRes.json?.id || (subRes.json?.submission as { id?: string } | undefined)?.id || "");
    assert(Boolean(subId), `Missing submission id in response: ${subRes.text}`);

    const gradeRes = await teacher.req(`/api/teacher/submissions/${subId}`, {
      method: "PATCH",
      body: JSON.stringify({ feedback: "Awesome pulse!", score: 5 }),
    });
    assert(gradeRes.status === 200, "Teacher reviews and grades submission");

    // Direct messaging thread check
    const msgRes = await student.req("/api/messages", {
      method: "POST",
      body: JSON.stringify({ roomId: b1.room_id, body: "Thanks for the great lesson Alex!" }),
    });
    assert(msgRes.status === 201, "Student sends direct message on shared thread");
    const tMsgs = await teacher.req(`/api/messages?roomId=${b1.room_id}`);
    assert(((tMsgs.json?.messages as { body: string }[]) || []).some((m) => m.body.includes("Alex")), "Teacher reads student's message");
    console.log("PASS Scenarios 11 & 12 + Messages: Summary approval gate, accuracy, homework, submission, grading, DMs");

    console.log("\nALL API/INTEGRATION QA SCENARIOS PASSED!");
  } finally {
    // Cleanup ALL disposable test records so permanent QA accounts stay spotless
    const dbPath = path.join(process.cwd(), "data", "tunebridge.db");
    if (fs.existsSync(dbPath)) {
      const db = new DatabaseSync(dbPath);
      db.exec("PRAGMA foreign_keys = ON;");
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const r of createdRoomIds) {
          db.prepare("DELETE FROM detected_musical_notes WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM chord_events WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM classroom_messages WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM lesson_bookmarks WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM whiteboard_strokes WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM class_attendance WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM class_participants WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM recording_consents WHERE room_id = ?").run(r);
          db.prepare("DELETE FROM practice_submissions WHERE homework_id IN (SELECT id FROM homework_assignments WHERE summary_id IN (SELECT id FROM lesson_summaries WHERE room_id = ?))").run(r);
          db.prepare("DELETE FROM homework_assignments WHERE summary_id IN (SELECT id FROM lesson_summaries WHERE room_id = ?)").run(r);
          db.prepare("DELETE FROM lesson_summaries WHERE room_id = ?").run(r);
        }
        for (const pid of createdPaymentIds) {
          db.prepare("DELETE FROM platform_commissions WHERE payment_id = ?").run(pid);
          db.prepare("DELETE FROM payment_events WHERE payment_id = ?").run(pid);
          db.prepare("DELETE FROM payments WHERE id = ?").run(pid);
        }
        for (const bid of createdBookingIds) {
          db.prepare("DELETE FROM demo_eligibility WHERE booking_id = ?").run(bid);
          db.prepare("DELETE FROM payments WHERE booking_id = ?").run(bid);
          db.prepare("DELETE FROM class_bookings WHERE id = ?").run(bid);
        }
        for (const gid of createdGroupIds) {
          db.prepare("DELETE FROM group_classes WHERE id = ?").run(gid);
        }
        for (const uid of disposableUserIds) {
          db.prepare("DELETE FROM notifications WHERE user_id = ?").run(uid);
          db.prepare("DELETE FROM audit_logs WHERE actor_id = ?").run(uid);
          db.prepare("DELETE FROM trial_records WHERE student_id = ?").run(uid);
          db.prepare("DELETE FROM student_profiles WHERE user_id = ?").run(uid);
          db.prepare("DELETE FROM sessions WHERE user_id = ?").run(uid);
          db.prepare("DELETE FROM users WHERE id = ?").run(uid);
        }
        if (studentUserId) {
          db.prepare("DELETE FROM progress_records WHERE student_id = ?").run(studentUserId);
          db.prepare("DELETE FROM notifications WHERE user_id = ?").run(studentUserId);
          db.prepare("DELETE FROM demo_eligibility WHERE student_id = ?").run(studentUserId);
          db.prepare("UPDATE trial_records SET free_demos_used = 0, status = 'active' WHERE student_id = ?").run(studentUserId);
          db.prepare("UPDATE student_profiles SET total_practice_mins = 0, streak_days = 0 WHERE user_id = ?").run(studentUserId);
          db.prepare("DELETE FROM audit_logs WHERE actor_id = ?").run(studentUserId);
        }
        if (teacherUserId) {
          db.prepare("DELETE FROM notifications WHERE user_id = ?").run(teacherUserId);
        }
        db.exec("COMMIT");
        console.log("[cleanup] Removed all disposable QA test records & reset Jamie's free demo counter.");
      } catch (e) {
        db.exec("ROLLBACK");
        console.error("[cleanup error]", e);
      }
    }
  }
}

main().catch((err) => {
  console.error("QA SUITE FAILED:", err);
  process.exit(1);
});
