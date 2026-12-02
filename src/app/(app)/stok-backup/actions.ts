"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { addBackupUnit, moveBackup, returnBackup, sendBackup } from "@/lib/device-service";
import { prisma } from "@/lib/db";
import { WorkflowError } from "@/lib/workflow";

type Result = { ok: true; message: string } | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof WorkflowError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan. Coba lagi." };
}

function refresh() {
  revalidatePath("/stok-backup");
  revalidatePath("/kasus", "layout");
}

export async function sendBackupAction(input: { deviceId: string; estateId: string; caseId?: string; reference?: string }): Promise<Result> {
  try {
    const r = await sendBackup(await requireUser(), input);
    refresh();
    return { ok: true, message: `GPS backup ${r.code} berhasil dikirim ke ${r.estate}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function returnBackupAction(loanId: string): Promise<Result> {
  try {
    const r = await returnBackup(await requireUser(), loanId);
    refresh();
    return { ok: true, message: `${r.code} tercatat kembali ke stok backup.` };
  } catch (e) {
    return fail(e);
  }
}

export async function addBackupUnitAction(input: { imei: string; estateCode: string; assetNo?: string; warrantyStart?: string }): Promise<Result> {
  try {
    const d = await addBackupUnit(await requireUser(), input);
    refresh();
    return { ok: true, message: `Unit ${d.backupCode} (${d.imei}) ditambahkan ke stok ${input.estateCode}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function moveBackupAction(deviceId: string, estateId: string): Promise<Result> {
  try {
    const r = await moveBackup(await requireUser(), deviceId, estateId);
    refresh();
    return { ok: true, message: `Unit dipindah ke stok ${r.estate} sebagai ${r.code}.` };
  } catch (e) {
    return fail(e);
  }
}

export type StockUnit = { id: string; code: string; imei: string; estateId: string | null; estateCode: string | null };

/** Stok backup tersedia untuk popup "Kirim backup": milik estate tsb + estate lain di region yang sama. */
export async function getEstateStockAction(estateId: string): Promise<{ ok: true; own: StockUnit[]; others: StockUnit[] } | { ok: false; error: string }> {
  const user = await requireUser();
  if (user.role !== "ROSIT" && user.role !== "OPTR") return { ok: false, error: "Hanya ROSIT / OPTR yang dapat mengirim backup." };
  const estate = await prisma.estate.findUnique({ where: { id: estateId } });
  if (!estate) return { ok: false, error: "Estate tidak ditemukan." };
  if (user.role === "ROSIT" && !user.regions.some((r) => r.id === estate.regionId)) return { ok: false, error: "Estate bukan wilayah Anda." };
  const units = await prisma.device.findMany({
    where: { kind: "BACKUP", status: "BACKUP", backupRegionId: estate.regionId, loans: { none: { returnedAt: null } } },
    include: { backupEstate: true },
    orderBy: { backupCode: "asc" },
  });
  const map = (u: (typeof units)[number]): StockUnit => ({ id: u.id, code: u.backupCode ?? u.imei, imei: u.imei, estateId: u.backupEstateId, estateCode: u.backupEstate?.code ?? null });
  return { ok: true, own: units.filter((u) => u.backupEstateId === estateId).map(map), others: units.filter((u) => u.backupEstateId !== estateId).map(map) };
}
