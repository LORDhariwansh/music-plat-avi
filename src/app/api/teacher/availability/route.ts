import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

const AvailSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTimeLocal: z.string().regex(/^\d{2}:\d{2}$/),
  endTimeLocal: z.string().regex(/^\d{2}:\d{2}$/),
  slotDurationMins: z.number().int().min(30).max(90).default(60),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = AvailSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid availability window" }, { status: 400 });

  const db = getDb();
  const id = newId("avl");
  db.prepare(`
    INSERT INTO teacher_availability (id, teacher_id, day_of_week, start_time_local, end_time_local, timezone, slot_duration_mins, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    id,
    auth.user.id,
    parsed.data.dayOfWeek,
    parsed.data.startTimeLocal,
    parsed.data.endTimeLocal,
    auth.user.timezone || "UTC",
    parsed.data.slotDurationMins
  );
  return NextResponse.json({ id, ok: true }, { status: 201 });
}

export async function DELETE(req: Request) {
  const auth = await requireApiUser(req, ["teacher", "admin"]);
  if ("response" in auth) return auth.response;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getDb();
  db.prepare("DELETE FROM teacher_availability WHERE id = ? AND teacher_id = ?").run(id, auth.user.id);
  return NextResponse.json({ ok: true });
}
