"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { addBackupUnit, moveBackup, moveBackupMany, receiveVendorStock, returnBackup, sendStockToRosit, swapBackup } from "@/lib/device-service";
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
  revalidatePath("/database-gps");
}

/** Data lama: unit yang dulu dipinjamkan, dicatat kembali. */
export async function returnBackupAction(loanId: string): Promise<Result> {
  try {
    const r = await returnBackup(await requireUser(), loanId);
    refresh();
    return { ok: true, message: `${r.code} tercatat kembali ke stok backup.` };
  } catch (e) {
    return fail(e);
  }
}

export async function addBackupUnitAction(input: { imei: string; location: string; assetNo?: string; warrantyStart?: string }): Promise<Result> {
  try {
    // location: "E:<kode estate>" (backup estate) atau "R:<kode region>" (stok ROSIT)
    const [kind, code] = [input.location.slice(0, 2), input.location.slice(2)];
    const d = await addBackupUnit(await requireUser(), {
      imei: input.imei,
      assetNo: input.assetNo,
      warrantyStart: input.warrantyStart,
      ...(kind === "E:" ? { estateCode: code } : { regionCode: code }),
    });
    refresh();
    return { ok: true, message: `Unit ${d.backupCode} (${d.imei}) ditambahkan ke ${kind === "E:" ? `backup ${code}` : `stok ROSIT ${code}`}.` };
  } catch (e) {
    return fail(e);
  }
}

/** estateId null = tarik kembali ke stok ROSIT region. */
export async function moveBackupAction(deviceId: string, estateId: string | null): Promise<Result> {
  try {
    const r = await moveBackup(await requireUser(), deviceId, estateId);
    refresh();
    return { ok: true, message: `Unit menjadi ${r.target} sebagai ${r.code}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function refillBackupAction(deviceIds: string[], estateId: string): Promise<Result> {
  try {
    const r = await moveBackupMany(await requireUser(), deviceIds, estateId);
    refresh();
    return { ok: true, message: `${r.count} unit dikirim menjadi ${r.target}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function swapBackupAction(caseId: string, unitId: string): Promise<Result> {
  try {
    const r = await swapBackup(await requireUser(), caseId, unitId);
    refresh();
    return { ok: true, message: `${r.caseNumber}: pemanen memakai backup ${r.code}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function receiveVendorStockAction(input: { imeis: string; reference?: string }): Promise<Result> {
  try {
    const n = await receiveVendorStock(await requireUser(), { imeis: input.imeis.split(/[\s,;]+/), reference: input.reference });
    refresh();
    return { ok: true, message: `${n} unit dari vendor tercatat di OPTR.` };
  } catch (e) {
    return fail(e);
  }
}

export async function sendStockToRositAction(input: { deviceIds: string[]; regionId: string; reference?: string }): Promise<Result> {
  try {
    const r = await sendStockToRosit(await requireUser(), input);
    refresh();
    return { ok: true, message: `${r.count} unit dikirim ke stok ROSIT ${r.region}.` };
  } catch (e) {
    return fail(e);
  }
}

export type StockUnit = { id: string; code: string; imei: string; estateId: string | null; estateCode: string | null };

/**
 * Unit untuk popup "Isi ulang backup estate": stok ROSIT region + backup estate lain di region yang sama.
 */
export async function getRefillStockAction(estateId: string): Promise<{ ok: true; region: string; rosit: StockUnit[]; others: StockUnit[] } | { ok: false; error: string }> {
  const user = await requireUser();
  if (user.role !== "ROSIT" && user.role !== "OPTR") return { ok: false, error: "Hanya ROSIT / OPTR yang dapat mengisi ulang backup estate." };
  const estate = await prisma.estate.findUnique({ where: { id: estateId }, include: { region: true } });
  if (!estate) return { ok: false, error: "Estate tidak ditemukan." };
  if (user.role === "ROSIT" && !user.regions.some((r) => r.id === estate.regionId)) return { ok: false, error: "Estate bukan wilayah Anda." };
  const units = await prisma.device.findMany({
    where: { kind: "BACKUP", status: "BACKUP", backupRegionId: estate.regionId, OR: [{ backupEstateId: null }, { backupEstateId: { not: estateId } }], loans: { none: { returnedAt: null } } },
    include: { backupEstate: true },
    orderBy: { backupCode: "asc" },
  });
  const map = (u: (typeof units)[number]): StockUnit => ({ id: u.id, code: u.backupCode ?? u.imei, imei: u.imei, estateId: u.backupEstateId, estateCode: u.backupEstate?.code ?? null });
  return { ok: true, region: estate.region.code, rosit: units.filter((u) => !u.backupEstateId).map(map), others: units.filter((u) => u.backupEstateId).map(map) };
}
