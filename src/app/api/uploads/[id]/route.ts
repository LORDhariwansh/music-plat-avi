import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/session";
import { readUploadedFileBytes } from "@/lib/providers/storage";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const file = db
    .prepare("SELECT * FROM stored_files WHERE id = ?")
    .get(id) as
    | {
        id: string;
        owner_id: string;
        purpose: string;
        original_name: string;
        mime_type: string;
        disk_filename: string;
        is_private: number;
      }
    | undefined;

  if (!file) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  if (file.is_private) {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const hasBookingWithOwner =
      file.purpose === "material"
        ? Boolean(
            db
              .prepare("SELECT 1 FROM class_bookings WHERE teacher_id = ? AND student_id = ? LIMIT 1")
              .get(file.owner_id, user.id)
          )
        : false;
    const isAllowed =
      user.id === file.owner_id ||
      user.role === "admin" ||
      (user.role === "teacher" && file.purpose === "practice_submission") ||
      (file.purpose === "material" && (user.role === "teacher" || hasBookingWithOwner));
    if (!isAllowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const bytes = await readUploadedFileBytes(file.disk_filename);
  if (!bytes) {
    return NextResponse.json({ error: "File bytes missing in storage" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": file.mime_type || "application/octet-stream",
      "Content-Disposition": `inline; filename="${file.original_name}"`,
    },
  });
}
