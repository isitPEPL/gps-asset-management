"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getCaseForUser, saveDraft, startCase, submitStep } from "@/lib/case-service";
import { stepPayload } from "@/lib/stage-forms";
import { WorkflowError, type Action } from "@/lib/workflow";
import { ALLOWED_MIME, MAX_FILE_BYTES, createUploadUrl } from "@/lib/storage";

type Result = { ok: true } | { ok: false; error: string };

function toError(e: unknown): Result {
  if (e instanceof WorkflowError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan. Coba lagi." };
}

export async function startCaseAction(_prev: Result | undefined, formData: FormData): Promise<Result> {
  const user = await requireUser();
  const imei = String(formData.get("imei") ?? "").trim();
  if (!/^\d{15}$/.test(imei)) return { ok: false, error: "IMEI harus 15 digit angka." };
  let caseId: string;
  try {
    ({ caseId } = await startCase(user, imei));
  } catch (e) {
    return toError(e);
  }
  redirect(`/kasus/${caseId}/tahap`);
}

export async function saveDraftAction(caseId: string, raw: unknown): Promise<Result> {
  try {
    const user = await requireUser();
    await saveDraft(user, caseId, stepPayload.parse(raw));
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function submitStepAction(caseId: string, action: Action, raw: unknown): Promise<Result> {
  try {
    const user = await requireUser();
    await submitStep(user, caseId, action, stepPayload.parse(raw));
  } catch (e) {
    return toError(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Minta URL upload langsung ke storage untuk satu file. */
export async function requestUploadAction(caseId: string, file: { name: string; mime: string; size: number }): Promise<{ ok: true; signedUrl: string; path: string } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!(await getCaseForUser(user, caseId))) return { ok: false, error: "Kasus tidak ditemukan." };
  if (!ALLOWED_MIME.includes(file.mime)) return { ok: false, error: "Format file harus JPG, PNG, atau PDF." };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: "Ukuran file maksimal 5 MB." };
  const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  try {
    const { signedUrl, path } = await createUploadUrl(`cases/${caseId}/${randomUUID()}-${safe}`);
    return { ok: true, signedUrl, path };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Penyimpanan file belum dikonfigurasi." };
  }
}
