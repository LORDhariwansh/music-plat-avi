import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getDb, newId } from "@/lib/db/client";
import {
  downloadFromSupabaseStorage,
  parseSupabaseStorageRef,
  uploadToSupabaseStorage,
} from "@/lib/supabase/storage";

const ALLOWED_EXTENSIONS = new Set([
  ".pdf", ".png", ".jpg", ".jpeg", ".webp",
  ".mp3", ".wav", ".m4a", ".ogg", ".webm", ".mp4", ".mov",
  ".txt", ".xml", ".musicxml", ".mid", ".midi",
]);

const MAX_BYTES = 25 * 1024 * 1024; // 25MB

export function getUploadDir(): string {
  const defaultDir = process.env.VERCEL ? "/tmp/uploads" : "./data/uploads";
  const raw = process.env.UPLOAD_STORAGE_DIR || defaultDir;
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

  const isPrivate = params.isPrivate !== false;
  const contentType = params.file.type || "application/octet-stream";
  const buffer = Buffer.from(await params.file.arrayBuffer());
  const storageProvider = (process.env.STORAGE_PROVIDER || "local").toLowerCase();

  let diskFilename = `${crypto.randomUUID()}${ext}`;
  if (storageProvider === "supabase") {
    const safeOwner = params.ownerId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const objectPath = `${params.purpose}/${safeOwner}/${diskFilename}`;
    const uploaded = await uploadToSupabaseStorage({
      buffer,
      objectPath,
      contentType,
      isPrivate,
    });
    diskFilename = uploaded.ref;
  } else {
    fs.writeFileSync(path.join(getUploadDir(), diskFilename), buffer);
  }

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
    contentType,
    params.file.size,
    diskFilename,
    isPrivate ? 1 : 0
  );

  return {
    id,
    originalName: orig,
    mimeType: contentType,
    sizeBytes: params.file.size,
  };
}

export async function readUploadedFileBytes(
  diskFilename: string
): Promise<Buffer | null> {
  const supabaseRef = parseSupabaseStorageRef(diskFilename);
  if (supabaseRef) {
    return downloadFromSupabaseStorage(supabaseRef.bucket, supabaseRef.objectPath);
  }
  const fullPath = path.join(getUploadDir(), path.basename(diskFilename));
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}
