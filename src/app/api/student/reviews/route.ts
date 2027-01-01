import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

const ReviewSchema = z.object({
  bookingId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).default(""),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req, ["student", "admin"]);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = ReviewSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid review" }, { status: 400 });

  const db = getDb();
  const booking = db
    .prepare("SELECT * FROM class_bookings WHERE id = ?")
    .get(parsed.data.bookingId) as Record<string, unknown> | undefined;
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  if (String(booking.student_id) !== auth.user.id && auth.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!["completed", "confirmed", "in_progress"].includes(String(booking.status))) {
    return NextResponse.json({ error: "You can only review attended lessons" }, { status: 400 });
  }

  db.prepare(`
    INSERT INTO reviews (id, booking_id, teacher_id, student_id, rating, comment, is_visible)
    VALUES (?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(booking_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment
  `).run(
    newId("rev"),
    parsed.data.bookingId,
    String(booking.teacher_id),
    auth.user.id,
    parsed.data.rating,
    parsed.data.comment
  );

  // Recompute teacher rating stats
  const stats = db
    .prepare("SELECT AVG(rating) as avg_r, COUNT(*) as cnt FROM reviews WHERE teacher_id = ? AND is_visible = 1")
    .get(String(booking.teacher_id)) as { avg_r: number; cnt: number };
  db.prepare("UPDATE teacher_profiles SET avg_rating = ?, review_count = ? WHERE user_id = ?").run(
    Number((stats.avg_r || 0).toFixed(2)),
    stats.cnt || 0,
    String(booking.teacher_id)
  );

  return NextResponse.json({ ok: true, avgRating: Number((stats.avg_r || 0).toFixed(2)) }, { status: 201 });
}
