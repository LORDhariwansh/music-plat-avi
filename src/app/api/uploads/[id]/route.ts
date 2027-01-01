import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/session";
import { getUploadDir } from "@/lib/providers/storage";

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
    const isAllowed =
      user.id === file.owner_id ||
      user.role === "admin" ||
      (user.role === "teacher" && file.purpose === "practice_submission") ||
      file.purpose === "material";
    if (!isAllowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const fullPath = path.join(getUploadDir(), path.basename(file.disk_filename));
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "File bytes missing on disk" }, { status: 404 });
  }
  const bytes = fs.readFileSync(fullPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": file.mime_type || "application/octet-stream",
      "Content-Disposition": `inline; filename="${file.original_name}"`,
    },
  });
}
