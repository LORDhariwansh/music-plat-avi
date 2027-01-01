import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db/client";
import { requireApiUser } from "@/lib/auth/session";

const ReportSchema = z.object({
  targetUserId: z.string().optional(),
  bookingId: z.string().optional(),
  category: z.enum(["conduct", "payment_dispute", "refund_request", "no_show", "abuse", "other"]),
  description: z.string().min(10).max(1500),
});

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = ReportSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Please provide a clear description (10+ chars)." }, { status: 400 });

  const db = getDb();
  const id = newId("rep");
  db.prepare(`
    INSERT INTO reports_and_disputes (id, reporter_id, target_user_id, booking_id, category, description, status)
    VALUES (?, ?, ?, ?, ?, ?, 'open')
  `).run(
    id,
    auth.user.id,
    parsed.data.targetUserId || null,
    parsed.data.bookingId || null,
    parsed.data.category,
    parsed.data.description
  );
  return NextResponse.json({ id, ok: true }, { status: 201 });
}
