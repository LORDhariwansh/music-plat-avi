import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { getDemoPolicy } from "@/lib/services/demoPolicy";
import { dispatchNotification } from "@/lib/providers/notifications";

const CreateClassSchema = z.object({
  mode: z.enum(["private", "group"]),
  title: z.string().min(3).max(160),
  description: z.string().max(1000).default(""),
  instrument: z.string().min(1),
  skillLevel: z.enum(["beginner", "intermediate", "advanced", "all"]).default("all"),
  genre: z.string().default("General"),
  language: z.string().default("en"),
  scheduledStartUtc: z.string().min(10),
  durationMins: z.number().int().min(15).max(180).default(60),
  maxStudents: z.number().int().min(2).max(50).default(8),
  priceUsd: z.number().min(0).max(500).default(25),
  currency: z.string().length(3).default("USD"),
  studentId: z.string().optional(),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateClassSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid class data" }, { status: 400 });
  }
  const d = parsed.data;
  const db = getDb();
  const policy = getDemoPolicy(db);
  const roomId = newId(d.mode === "group" ? "room_grp" : "room_prv");

  if (d.mode === "group") {
    const cappedSize = Math.min(d.maxStudents, policy.max_global_group_size || 25);
    const gid = newId("grp");
    db.prepare(`
      INSERT INTO group_classes (
        id, teacher_id, room_id, title, description, instrument, skill_level,
        genre, language, scheduled_start_utc, duration_mins, max_students,
        price_cents, currency, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')
    `).run(
      gid,
      auth.user.id,
      roomId,
      d.title,
      d.description,
      d.instrument,
      d.skillLevel,
      d.genre,
      d.language,
      d.scheduledStartUtc,
      d.durationMins,
      cappedSize,
      Math.round(d.priceUsd * 100),
      d.currency.toUpperCase()
    );

    db.prepare(`
      INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status)
      VALUES (?, ?, ?, 'host', 'admitted')
    `).run(newId("prt"), roomId, auth.user.id);

    return NextResponse.json(
      { groupClass: db.prepare("SELECT * FROM group_classes WHERE id = ?").get(gid) },
      { status: 201 }
    );
  }

  // Private lesson created by teacher
  const studentId = d.studentId;
  if (!studentId) {
    return NextResponse.json({ error: "Select a student for a private class" }, { status: 400 });
  }
  const student = db.prepare("SELECT id, timezone FROM users WHERE id = ?").get(studentId) as
    | { id: string; timezone: string }
    | undefined;
  if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

  const bid = newId("bkg");
  db.prepare(`
    INSERT INTO class_bookings (
      id, room_id, mode, teacher_id, student_id, instrument, title,
      is_demo, is_free_demo, scheduled_start_utc, duration_mins, student_timezone,
      teacher_timezone, status, price_cents, currency, idempotency_key, meeting_provider
    ) VALUES (?, ?, 'private', ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, 'confirmed', ?, ?, ?, 'webrtc_mesh')
  `).run(
    bid,
    roomId,
    auth.user.id,
    studentId,
    d.instrument,
    d.title,
    d.scheduledStartUtc,
    d.durationMins,
    student.timezone || "UTC",
    auth.user.timezone || "UTC",
    Math.round(d.priceUsd * 100),
    d.currency.toUpperCase(),
    `tchr_${bid}`
  );

  db.prepare(`
    INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status)
    VALUES (?, ?, ?, 'host', 'admitted')
  `).run(newId("prt"), roomId, auth.user.id);
  db.prepare(`
    INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status)
    VALUES (?, ?, ?, 'student', 'admitted')
  `).run(newId("prt"), roomId, studentId);

  dispatchNotification({
    userId: studentId,
    category: "booking",
    title: "New private lesson scheduled",
    body: `${auth.user.full_name} scheduled "${d.title}".`,
    linkUrl: `/classroom/${roomId}`,
  }).catch(() => {});

  return NextResponse.json(
    { booking: db.prepare("SELECT * FROM class_bookings WHERE id = ?").get(bid) },
    { status: 201 }
  );
}
