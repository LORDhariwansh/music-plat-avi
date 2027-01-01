import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getDb, newId } from "@/lib/db/client";

const ALLOWED_EXTENSIONS = new Set([
  ".pdf", ".png", ".jpg", ".jpeg", ".webp",
  ".mp3", ".wav", ".m4a", ".ogg", ".webm", ".mp4", ".mov",
  ".txt", ".xml", ".musicxml", ".mid", ".midi",
]);

const MAX_BYTES = 25 * 1024 * 1024; // 25MB

export function getUploadDir(): string {
  const raw = process.env.UPLOAD_STORAGE_DIR || "./data/uploads";
  const dir = path.isAbsolute(raw) ? raw : path.join(process.cwd(), raw);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function saveUploadedFile(params: {
  file: File;
  ownerId: string;
  purpose: "qualification" | "photo" | "material" | "practice_submission";
  isPrivate?: boolean;
}): Promise<{ id: string; originalName: string; mimeType: string; sizeBytes: number }> {
  if (params.file.size <= 0 || params.file.size > MAX_BYTES) {
    throw new Error("File size must be between 1 byte and 25 MB.");
  }
  const orig = path.basename(params.file.name || "upload.bin").replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = path.extname(orig).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file type (${ext || "unknown"}).`);
  }

  const diskFilename = `${crypto.randomUUID()}${ext}`;
  const buffer = Buffer.from(await params.file.arrayBuffer());
  fs.writeFileSync(path.join(getUploadDir(), diskFilename), buffer);

  const id = newId("file");
  const db = getDb();
  db.prepare(`
    INSERT INTO stored_files (id, owner_id, purpose, original_name, mime_type, size_bytes, disk_filename, is_private)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.ownerId,
    params.purpose,
    orig,
    params.file.type || "application/octet-stream",
    params.file.size,
    diskFilename,
    params.isPrivate === false ? 0 : 1
  );

  return {
    id,
    originalName: orig,
    mimeType: params.file.type || "application/octet-stream",
    sizeBytes: params.file.size,
  };
}
