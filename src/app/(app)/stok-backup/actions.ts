"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { returnBackup, sendBackup } from "@/lib/device-service";
import { WorkflowError } from "@/lib/workflow";

type Result = { ok: true; message: string } | { ok: false; error: string };

function fail(e: unknown): Result {
  if (e instanceof WorkflowError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan. Coba lagi." };
}

export async function sendBackupAction(input: { deviceId: string; estateId: string; caseId?: string; reference?: string }): Promise<Result> {
  try {
    const r = await sendBackup(await requireUser(), input);
    revalidatePath("/stok-backup");
    return { ok: true, message: `GPS backup ${r.code} berhasil dikirim ke ${r.estate}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function returnBackupAction(loanId: string): Promise<Result> {
  try {
    const r = await returnBackup(await requireUser(), loanId);
    revalidatePath("/stok-backup");
    return { ok: true, message: `${r.code} tercatat kembali ke stok ROSIT.` };
  } catch (e) {
    return fail(e);
  }
}
