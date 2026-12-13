import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Penyimpanan file (foto & dokumen) di bucket privat.
 * Implementasi saat ini: Supabase Storage. Untuk pindah ke S3 / R2 / MinIO cukup ganti isi file ini.
 */
export const BUCKET = process.env.STORAGE_BUCKET ?? "lampiran";
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

let client: SupabaseClient | null = null;
function admin(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum di-set.");
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}

/** URL upload sekali pakai; browser meng-upload langsung ke storage (tidak lewat server, hemat batas 4.5MB Vercel). */
export async function createUploadUrl(path: string): Promise<{ signedUrl: string; path: string }> {
  const { data, error } = await admin().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(`Gagal membuat URL upload: ${error?.message}`);
  return { signedUrl: data.signedUrl, path: data.path };
}

/** URL baca sementara (1 jam) untuk file di bucket privat. */
export async function createViewUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await admin().storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
  if (error || !data) return {};
  return Object.fromEntries(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl]));
}
