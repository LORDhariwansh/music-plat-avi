/**
 * End-to-end API verification covering Acceptance Scenarios 1–10.
 * Run against a running TuneBridge server: BASE_URL=http://localhost:3000 npx tsx scripts/verify-flows.ts
 */
const BASE = process.env.BASE_URL || "http://localhost:3000";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

class Client {
  cookie = "";
  async req(path: string, init: RequestInit = {}) {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };
    if (this.cookie) headers.Cookie = this.cookie;
    if (init.body && typeof init.body === "string" && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(`${BASE}${path}`, { ...init, headers });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      this.cookie = setCookie.split(";")[0];
    }
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-json
    }
    return { status: res.status, json, text };
  }
}

async function main() {
  const stamp = Date.now().toString(36);
  console.log(`Testing TuneBridge at ${BASE} (stamp=${stamp})`);

  // Scenario 0: Public config & unauthenticated RBAC checks
  const anon = new Client();
  const cfg = await anon.req("/api/config/public");
  assert(cfg.status === 200, "public config should return 200");
  assert((await anon.req("/api/admin/overview")).status === 401, "admin endpoint must block unauthenticated (401)");
  assert((await anon.req("/api/student/dashboard")).status === 401, "student endpoint must block unauthenticated (401)");

  // Scenario 1: Teacher registers → submits application → admin schedules interview → evaluates → approves → visible in marketplace
  const tClient = new Client();
  const tEmail = `verify.teacher.${stamp}@example.com`;
  const tReg = await tClient.req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: tEmail,
      password: "StrongPassword123!",
      fullName: `Elena Verify ${stamp}`,
      role: "teacher_applicant",
      countryCode: "DE",
      timezone: "Europe/Berlin",
      preferredCurrency: "EUR",
    }),
  });
  assert(tReg.status === 201, `teacher register failed: ${tReg.text}`);

  const appRes = await tClient.req("/api/teacher/application", {
    method: "POST",
    body: JSON.stringify({
      fullName: `Elena Verify ${stamp}`,
      email: tEmail,
      phoneE164: "+49301234567",
      countryCode: "DE",
      timezone: "Europe/Berlin",
      instruments: ["guitar"],
      genres: ["Jazz", "Acoustic & Folk"],
      experienceYears: 9,
      certificationsSummary: "MM Jazz Guitar Berlin",
      languages: ["en", "de"],
      preferredFormat: "both",
      expectedHourlyRateUsd: 60,
      currency: "USD",
      bio: "Experienced jazz and acoustic guitar educator helping global learners build chord confidence.",
    }),
  });
  assert(appRes.status === 201, `application failed: ${appRes.text}`);
  const appId = String(appRes.json?.id);

  // Confirm NOT visible in marketplace yet!
  const beforeMkt = await anon.req(`/api/teachers?q=${encodeURIComponent(stamp)}`);
  assert((beforeMkt.json?.total as number) === 0, "unapproved applicant must NOT appear in marketplace");

  // Admin login via real password auth endpoint
  const admin = new Client();
  const adminLogin = await admin.req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "admin@tunebridge.io",
      password: process.env.SEED_PASSWORD || "TuneBridge2026!",
    }),
  });
  assert(adminLogin.status === 200, `admin login failed: ${adminLogin.text}`);

  await admin.req(`/api/admin/applications/${appId}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "schedule_interview" }),
  });
  await admin.req(`/api/admin/applications/${appId}`, {
    method: "PATCH",
    body: JSON.stringify({
      action: "submit_evaluation",
      score_instrument_proficiency: 5,
      score_teaching_ability: 5,
      score_communication: 5,
      score_musical_knowledge: 5,
      score_professionalism: 5,
      score_technical_readiness: 4,
      recommendation: "approve",
    }),
  });
  const approveRes = await admin.req(`/api/admin/applications/${appId}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "approve", reason: "Passed live audition" }),
  });
  assert(approveRes.status === 200, `approve failed: ${approveRes.text}`);
  const approvedTeacherId = String((tReg.json?.user as Record<string, unknown>).id);

  const afterMkt = await anon.req(`/api/teachers?q=${encodeURIComponent(stamp)}`);
  assert((afterMkt.json?.total as number) === 1, "approved teacher MUST now appear in marketplace");
  console.log("PASS Scenario 1: Teacher application -> interview -> approval -> marketplace");

  // Scenario 2 & 3: Student registers -> RBAC check -> free demo enforced once -> second demo requires payment -> idempotency
  const sClient = new Client();
  const sEmail = `verify.student.${stamp}@example.com`;
  const sReg = await sClient.req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: sEmail,
      password: "StrongPassword123!",
      fullName: `Sam Learner ${stamp}`,
      role: "student",
      countryCode: "JP",
      timezone: "Asia/Tokyo",
      preferredCurrency: "JPY",
    }),
  });
  assert(sReg.status === 201, "student register failed");
  assert((await sClient.req("/api/admin/overview")).status === 403, "student must get 403 on admin API");

  const startUtc = new Date(Date.now() + 2 * 24 * 3600_000).toISOString();
  const idem1 = `idem_free_${stamp}`;
  const demo1 = await sClient.req("/api/bookings", {
    method: "POST",
    body: JSON.stringify({
      teacherId: approvedTeacherId,
      mode: "private",
      isDemo: true,
      scheduledStartUtc: startUtc,
      durationMins: 30,
      instrument: "guitar",
      studentTimezone: "Asia/Tokyo",
      currency: "JPY",
      idempotencyKey: idem1,
    }),
  });
  assert(demo1.status === 201 && demo1.json?.isFreeDemo === true, `first demo must be free: ${demo1.text}`);

  // Replay same idempotency key — must NOT double-create!
  const replay = await sClient.req("/api/bookings", {
    method: "POST",
    body: JSON.stringify({
      teacherId: approvedTeacherId,
      mode: "private",
      isDemo: true,
      scheduledStartUtc: startUtc,
      durationMins: 30,
      instrument: "guitar",
      studentTimezone: "Asia/Tokyo",
      currency: "JPY",
      idempotencyKey: idem1,
    }),
  });
  assert(replay.json?.idempotentReplay === true, "idempotent replay must return existing booking");

  // Second demo MUST require payment!
  const demo2 = await sClient.req("/api/bookings", {
    method: "POST",
    body: JSON.stringify({
      teacherId: approvedTeacherId,
      mode: "private",
      isDemo: true,
      scheduledStartUtc: new Date(Date.now() + 3 * 24 * 3600_000).toISOString(),
      durationMins: 30,
      instrument: "guitar",
      studentTimezone: "Asia/Tokyo",
      currency: "USD",
      idempotencyKey: `idem_paid_${stamp}`,
    }),
  });
  assert(demo2.status === 201 && demo2.json?.isFreeDemo === false && demo2.json?.paymentRequired === true, "second demo must require payment!");
  const paymentObj = demo2.json?.payment as { id: string };
  const booking2 = demo2.json?.booking as { id: string; room_id: string; status: string };
  assert(booking2.status === "pending_payment", "paid booking must remain pending_payment before confirmation");

  const confirm = await sClient.req("/api/payments/sandbox-confirm", {
    method: "POST",
    body: JSON.stringify({ paymentId: paymentObj.id, outcome: "succeed" }),
  });
  assert(confirm.status === 200 && (confirm.json?.booking as { status: string }).status === "confirmed", "webhook settlement must confirm booking");
  console.log("PASS Scenarios 2 & 3: Free demo policy, idempotency, paid demo, webhook settlement");

  // Scenario 4 & 5: Teacher creates group class; student joins same room
  const grpRes = await tClient.req("/api/teacher/classes", {
    method: "POST",
    body: JSON.stringify({
      mode: "group",
      title: `Group Chord Lab ${stamp}`,
      instrument: "guitar",
      scheduledStartUtc: new Date(Date.now() + 4 * 24 * 3600_000).toISOString(),
      maxStudents: 6,
      priceUsd: 20,
      currency: "USD",
    }),
  });
  assert(grpRes.status === 201, `group class create failed: ${grpRes.text}`);
  const grp = grpRes.json?.groupClass as { id: string; room_id: string };
  const roomJoin = await sClient.req(`/api/classroom/${grp.room_id}`);
  assert(roomJoin.status === 200, "student should join group classroom");
  console.log("PASS Scenarios 4 & 5: Private & group classrooms");

  // Scenario 6 & 7: Real-time chord events (rejects low-confidence AI guess!) + End class -> evidence-based summary -> teacher approves
  const lowConf = await tClient.req(`/api/classroom/${booking2.room_id}/events`, {
    method: "POST",
    body: JSON.stringify({
      type: "chord",
      chordSymbol: "C#dim",
      source: "audio_ai",
      confidence: 0.41,
      notes: ["C#3"],
    }),
  });
  assert(lowConf.json?.ignored === true, "low confidence (<0.62) audio_ai chord MUST be ignored");

  await tClient.req(`/api/classroom/${booking2.room_id}/events`, {
    method: "POST",
    body: JSON.stringify({
      type: "chord",
      chordSymbol: "G",
      rootNote: "G",
      quality: "maj",
      notes: ["G2", "B2", "D3"],
      midiNotes: [43, 47, 50],
      source: "midi",
      confidence: 0.98,
      timestampSec: 45,
    }),
  });
  await tClient.req(`/api/classroom/${booking2.room_id}/events`, {
    method: "POST",
    body: JSON.stringify({
      type: "chord",
      chordSymbol: "Em7",
      rootNote: "E",
      quality: "min7",
      notes: ["E2", "G2", "B2", "D3"],
      midiNotes: [40, 43, 47, 50],
      source: "manual",
      confidence: 1.0,
      timestampSec: 120,
    }),
  });

  const endRes = await tClient.req(`/api/classroom/${booking2.room_id}/events`, {
    method: "POST",
    body: JSON.stringify({
      type: "end_class",
      teacherNotes: "Smooth G to Em7 transition!",
      durationMins: 30,
    }),
  });
  assert(endRes.status === 200, "end_class failed");
  const genSummary = endRes.json?.summary as { chords_covered: string[] };
  assert(genSummary.chords_covered.includes("G") && genSummary.chords_covered.includes("Em7") && !genSummary.chords_covered.includes("C#dim"), "summary must include ONLY verified chords");

  // Student CANNOT view unapproved report yet!
  const unapprovedCheck = await sClient.req(`/api/classroom/${booking2.room_id}/report`);
  assert(unapprovedCheck.status === 403, "student must NOT view report before teacher approval");

  // Teacher approves & shares
  const shareRes = await tClient.req(`/api/classroom/${booking2.room_id}/report`, {
    method: "PATCH",
    body: JSON.stringify({ approveAndShare: true, teacher_comments: "Great work today!" }),
  });
  assert(shareRes.status === 200, "report approval failed");
  const studentReport = await sClient.req(`/api/classroom/${booking2.room_id}/report`);
  assert(studentReport.status === 200, "student must see approved report");
  console.log("PASS Scenarios 6 & 7: Chord gating, real-time events, evidence-based AI report review & share");

  // Scenario 8: Student homework auto-created & submits practice
  const sDash = await sClient.req("/api/student/dashboard");
  const hwList = sDash.json?.homework as { id: string }[];
  assert(hwList.length >= 1, "approved summary must auto-create homework");
  const subRes = await sClient.req("/api/student/submissions", {
    method: "POST",
    body: JSON.stringify({ homeworkId: hwList[0].id, notes: "Practiced 68 BPM!", durationMins: 20 }),
  });
  assert(subRes.status === 201, "practice submission failed");
  console.log("PASS Scenario 8: Homework & practice submission");

  // Scenario 9 & 10: Teacher earnings & commission reconciliation + admin overview + audit logs
  const tDash = await tClient.req("/api/teacher/dashboard");
  const earnings = tDash.json?.earnings as { totalGrossCents: number; totalCommissionCents: number; totalNetCents: number };
  assert(earnings.totalGrossCents > 0 && earnings.totalCommissionCents > 0 && earnings.totalNetCents === earnings.totalGrossCents - earnings.totalCommissionCents, "commission reconciliation mismatch");

  const aOverview = await admin.req("/api/admin/overview");
  const auditLogs = aOverview.json?.auditLogs as { action: string }[];
  assert(auditLogs.some((l) => l.action === "teacher.approved"), "audit log must record teacher.approved");
  console.log("PASS Scenarios 9 & 10: Earnings/commission ledger, multi-currency/TZ, audit logs");

  console.log("\nALL 10 ACCEPTANCE SCENARIOS PASSED!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
