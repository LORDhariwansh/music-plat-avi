import { getSupabaseAdmin, getSupabaseConfig } from "./server";

export const SUPABASE_PREFIX = "supabase:";
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export function parseSupabaseStorageRef(
  ref: string
): { bucket: string; objectPath: string } | null {
  if (!ref.startsWith(SUPABASE_PREFIX)) return null;
  const rest = ref.slice(SUPABASE_PREFIX.length);
  const sep = rest.indexOf(":");
  if (sep <= 0 || sep === rest.length - 1) return null;
  return {
    bucket: rest.slice(0, sep),
    objectPath: rest.slice(sep + 1),
  };
}

export function formatSupabaseStorageRef(bucket: string, objectPath: string): string {
  return `${SUPABASE_PREFIX}${bucket}:${objectPath}`;
}

export async function ensureStorageBuckets(): Promise<{
  privateBucket: string;
  publicBucket: string;
  created: string[];
}> {
  const cfg = getSupabaseConfig();
  const supabase = getSupabaseAdmin();

  const { data: existing, error: listErr } = await supabase.storage.listBuckets();
  if (listErr) {
    throw new Error(`Failed to list Supabase Storage buckets: ${listErr.message}`);
  }

  const existingNames = new Set((existing || []).map((b) => b.name));
  const created: string[] = [];

  for (const target of [
    { name: cfg.privateBucket, isPublic: false },
    { name: cfg.publicBucket, isPublic: true },
  ]) {
    if (!existingNames.has(target.name)) {
      const { error } = await supabase.storage.createBucket(target.name, {
        public: target.isPublic,
        fileSizeLimit: MAX_UPLOAD_BYTES,
      });
      if (error && !/already exists/i.test(error.message)) {
        throw new Error(
          `Failed to create Supabase Storage bucket "${target.name}": ${error.message}`
        );
      }
      created.push(target.name);
    }
  }

  return {
    privateBucket: cfg.privateBucket,
    publicBucket: cfg.publicBucket,
    created,
  };
}

export async function uploadToSupabaseStorage(params: {
  buffer: Buffer;
  objectPath: string;
  contentType: string;
  isPrivate: boolean;
}): Promise<{ bucket: string; objectPath: string; ref: string }> {
  const cfg = getSupabaseConfig();
  const bucket = params.isPrivate ? cfg.privateBucket : cfg.publicBucket;
  const supabase = getSupabaseAdmin();

  const { error } = await supabase.storage
    .from(bucket)
    .upload(params.objectPath, params.buffer, {
      contentType: params.contentType || "application/octet-stream",
      upsert: false,
    });

  if (error) {
    throw new Error(`Supabase Storage upload failed: ${error.message}`);
  }

  return {
    bucket,
    objectPath: params.objectPath,
    ref: formatSupabaseStorageRef(bucket, params.objectPath),
  };
}

export async function downloadFromSupabaseStorage(
  bucket: string,
  objectPath: string
): Promise<Buffer | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage.from(bucket).download(objectPath);
  if (error || !data) {
    return null;
  }
  const ab = await data.arrayBuffer();
  return Buffer.from(ab);
}

export async function createSignedDownloadUrl(
  bucket: string,
  objectPath: string,
  expiresInSeconds = 300
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(objectPath, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Failed to generate signed download URL");
  }
  return data.signedUrl;
}

export async function deleteFromSupabaseStorage(
  bucket: string,
  objectPath: string
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage.from(bucket).remove([objectPath]);
  if (error) {
    throw new Error(`Supabase Storage delete failed: ${error.message}`);
  }
}
