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
  if (!ALLOWED_MIME.includes(file.mime)) return { ok: false, error: "Format file harus JPG, PNG, PDF, atau Word." };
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

export type CaseSummary = {
  id: string;
  number: string;
  stage: string;
  stageLabel: string;
  isFinal: boolean;
  isDraft: boolean;
  isImported: boolean;
  owner: string | null;
  canAct: boolean;
  imei: string;
  replacementImei: string | null;
  estate: string;
  region: string;
  division: string | null;
  reporter: string;
  pemanen: string | null;
  damageType: string | null;
  category: string | null;
  warranty: string | null;
  outcome: string | null;
  reportedAt: string;
  closedAt: string | null;
  /** Total lapor → selesai, hanya untuk kasus yang sudah ditutup */
  totalDuration: string | null;
  chronology: string | null;
  attachments: number;
  timeline: { stage: string; label: string; role: string; date: string | null; duration: string | null; state: "done" | "current" | "pending" }[];
};

/** Ringkasan kasus untuk popup "Detail Laporan" (mockup hal. 15). */
export async function getCaseSummaryAction(caseId: string): Promise<{ ok: true; data: CaseSummary } | { ok: false; error: string }> {
  const user = await requireUser();
  const c = await getCaseForUser(user, caseId);
  if (!c) return { ok: false, error: "Kasus tidak ditemukan atau di luar cakupan Anda." };
  const { HAPPY_PATH, STAGE_LABEL, STAGE_OWNER, isFinal } = await import("@/lib/workflow");
  const { ROLE_LABEL } = await import("@/lib/roles");
  const { WARRANTY_LABEL, OUTCOME_LABEL, DAMAGE_CATEGORIES } = await import("@/lib/checklists");
  const { fmtDateTime, fmtDate } = await import("@/lib/format");
  const { fmtDays, stageDurations, totalMs } = await import("@/lib/duration");
  const durations = stageDurations(c);
  const total = c.closedAt ? totalMs(c) : null;
  const stage = c.stage as keyof typeof STAGE_LABEL;
  const path = stage === "SELESAI_DI_ESTATE" ? (["PENGECEKAN_AWAL"] as const) : HAPPY_PATH;
  const lastDate = (s: string) => {
    const step = [...c.steps].reverse().find((st) => st.stage === s);
    const log = [...c.logs].reverse().find((l) => l.stage === s);
    return step ? fmtDate(step.submittedAt) : log ? fmtDate(log.createdAt) : null;
  };
  const owner = STAGE_OWNER[stage];
  return {
    ok: true,
    data: {
      id: c.id,
      number: c.number,
      stage,
      stageLabel: STAGE_LABEL[stage],
      isFinal: isFinal(stage),
      isDraft: c.isDraft,
      isImported: c.isImported,
      owner: owner ? ROLE_LABEL[owner] : null,
      canAct: owner === user.role,
      imei: c.device.imei,
      replacementImei: c.replacementDevice?.imei ?? null,
      estate: c.estate.code,
      region: c.region.code,
      division: (c.replacementDevice ?? c.device).division,
      reporter: c.reporter.name,
      pemanen: c.pemanen,
      damageType: c.damageType,
      category: DAMAGE_CATEGORIES.find((d) => d.value === c.damageCategory)?.label ?? null,
      warranty: c.warrantyStatus ? WARRANTY_LABEL[c.warrantyStatus] : null,
      outcome: c.outcome ? OUTCOME_LABEL[c.outcome] : null,
      reportedAt: fmtDateTime(c.reportedAt),
      closedAt: c.closedAt ? fmtDateTime(c.closedAt) : null,
      totalDuration: total === null ? null : fmtDays(total),
      chronology: c.chronology,
      attachments: c.attachments.length,
      timeline: path.map((s) => {
        const o = STAGE_OWNER[s];
        const idx = path.indexOf(s as never);
        const cur = path.indexOf(stage as never);
        const state: "done" | "current" | "pending" = s === stage ? "current" : isFinal(stage) || (cur >= 0 && idx < cur) ? "done" : "pending";
        const ms = state === "pending" ? undefined : durations.get(s);
        return { stage: s, label: STAGE_LABEL[s], role: o ? ROLE_LABEL[o] : "", date: lastDate(s), duration: ms === undefined ? null : fmtDays(ms), state };
      }),
    },
  };
}
