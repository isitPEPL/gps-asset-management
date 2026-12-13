"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { createDevice, decideReplacedDevice, importDevices, updateDevice, type DeviceEditInput, type NewDeviceInput } from "@/lib/device-service";
import { WorkflowError } from "@/lib/workflow";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof WorkflowError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan. Coba lagi." };
}

export async function createDeviceAction(input: NewDeviceInput): Promise<Result> {
  try {
    await createDevice(await requireUser(), input);
    revalidatePath("/database-gps");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function importDevicesAction(csv: string): Promise<Result<{ created: number; errors: string[] }>> {
  try {
    const r = await importDevices(await requireUser(), csv);
    revalidatePath("/database-gps");
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}

export async function decideDeviceAction(deviceId: string, decision: "STOK" | "AFKIR" | "HILANG"): Promise<Result> {
  try {
    await decideReplacedDevice(await requireUser(), deviceId, decision);
    revalidatePath("/database-gps");
    revalidatePath("/stok-backup");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateDeviceAction(deviceId: string, input: DeviceEditInput): Promise<Result> {
  try {
    await updateDevice(await requireUser(), deviceId, input);
    revalidatePath("/database-gps");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export type DeviceHistory = {
  id: string;
  imei: string;
  assetNo: string | null;
  backupCode: string | null;
  kind: string;
  status: string;
  location: string;
  psm: string | null;
  division: string | null;
  pemanen: string | null;
  ownership: string | null;
  vendor: string | null;
  installDate: string | null;
  installDateIso: string | null;
  warrantyStartIso: string | null;
  warrantyText: string;
  replaces: string | null;
  replacedBy: string | null;
  loans: string[];
  activeCase: { id: string; number: string; stage: string } | null;
  events: { id: string; at: string; text: string; caseId: string | null; caseNumber: string | null }[];
};

/** Data popup "Riwayat perangkat" di Database GPS. */
export async function getDeviceHistoryAction(imei: string): Promise<{ ok: true; data: DeviceHistory } | { ok: false; error: string }> {
  const user = await requireUser();
  const { getDeviceDetail } = await import("@/lib/device-queries");
  const { fmtDate, fmtDateTime } = await import("@/lib/format");
  const { warrantyDaysLeft, warrantyEnd } = await import("@/lib/warranty");
  const { STAGE_LABEL } = await import("@/lib/workflow");
  const d = await getDeviceDetail(user, imei);
  if (!d) return { ok: false, error: `IMEI ${imei} tidak ditemukan atau di luar cakupan Anda.` };
  const left = warrantyDaysLeft(d.warrantyStart);
  const active = [...d.cases, ...d.replacementFor][0];
  return {
    ok: true,
    data: {
      id: d.id,
      imei: d.imei,
      assetNo: d.assetNo,
      backupCode: d.backupCode,
      kind: d.kind,
      status: d.status,
      location:
        d.kind === "BACKUP"
          ? `Stok backup ${d.backupRegion?.code ?? "-"}`
          : `${d.userEstate?.code ?? "-"} · ${d.userEstate?.region.code ?? "-"}${d.ownerEstate && d.ownerEstate.id !== d.userEstate?.id ? ` (asal ${d.ownerEstate.code})` : ""}`,
      psm: d.userEstate?.region.psm ?? d.backupRegion?.psm ?? null,
      division: d.division,
      pemanen: d.pemanen,
      ownership: d.ownership ?? (d.kind === "BACKUP" ? "Backup ROSIT" : null),
      vendor: d.vendor?.name ?? null,
      installDate: d.installDate ? fmtDate(d.installDate) : null,
      installDateIso: d.installDate?.toISOString().slice(0, 10) ?? null,
      warrantyStartIso: d.warrantyStart?.toISOString().slice(0, 10) ?? null,
      warrantyText: d.warrantyStart
        ? `${fmtDate(d.warrantyStart)} – ${fmtDate(warrantyEnd(d.warrantyStart))} · ${left ? `sisa ${left} hari` : "habis"}`
        : "Tidak diketahui",
      replaces: d.replaces?.imei ?? null,
      replacedBy: d.replacedBy?.imei ?? null,
      loans: d.loans.map((l) => `Dipinjam ${l.estate.code}${l.case ? ` untuk ${l.case.number}` : ""} sejak ${fmtDate(l.sentAt)}`),
      activeCase: active && user.role !== "KTU" ? { id: active.id, number: active.number, stage: STAGE_LABEL[active.stage as keyof typeof STAGE_LABEL] } : null,
      events: d.events.map((e) => ({ id: e.id, at: fmtDateTime(e.occurredAt), text: e.description, caseId: user.role === "KTU" ? null : (e.case?.id ?? null), caseNumber: user.role === "KTU" ? null : (e.case?.number ?? null) })),
    },
  };
}
