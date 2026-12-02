import "server-only";
import type { DeviceStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { deviceScope, type CurrentUser } from "./session";
import { WorkflowError } from "./workflow";

type Tx = Prisma.TransactionClient;

export const DEVICE_STATUS_LABEL: Record<DeviceStatus, string> = {
  AKTIF: "Aktif",
  REPAIR: "Repair",
  BACKUP: "Backup",
  HILANG: "Hilang",
  DIGANTI_MENUNGGU: "Diganti – menunggu keputusan",
  AFKIR: "Afkir",
};

/** Tahap di mana unit sudah meninggalkan estate sehingga estate butuh backup ROSIT. */
/** Sejak laporan diterima ROSIT, ROSIT bisa langsung mengirim backup milik estate tsb (Q61). */
export const NEEDS_BACKUP_STAGES = ["VERIFIKASI_ROSIT", "PEMERIKSAAN_OPTR", "PERBAIKAN_VENDOR", "QC_OPTR", "ROSIT_PASCA_QC"] as const;

function requireRole(user: CurrentUser, roles: CurrentUser["role"][]) {
  if (!roles.includes(user.role)) throw new WorkflowError("Anda tidak berhak melakukan tindakan ini.");
}

/** Kode backup per estate: BCK-SBNE-001, BCK-SBNE-002, ... */
async function nextBackupCode(tx: Tx, estateCode: string): Promise<string> {
  const prefix = `BCK-${estateCode}-`;
  const rows = await tx.device.findMany({ where: { backupCode: { startsWith: prefix } }, select: { backupCode: true } });
  const max = rows.reduce((m, r) => Math.max(m, Number(r.backupCode?.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

function parseDate(v: string | undefined | null): Date | null {
  if (!v) return null;
  const s = v.trim();
  // terima YYYY-MM-DD atau DD/MM/YYYY
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const d = m ? new Date(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T08:00:00+07:00`) : new Date(`${s}T08:00:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export type NewDeviceInput = {
  imei: string;
  assetNo?: string;
  kind: "OPERASIONAL" | "BACKUP";
  estateCode?: string;
  regionCode?: string;
  pemanen?: string;
  division?: string;
  installDate?: string;
  warrantyStart?: string;
};

async function createDeviceTx(tx: Tx, actor: CurrentUser, input: NewDeviceInput) {
  const imei = input.imei.trim();
  if (!/^\d{15}$/.test(imei)) throw new WorkflowError(`IMEI "${imei}" harus 15 digit angka.`);
  if (await tx.device.findUnique({ where: { imei } })) throw new WorkflowError(`IMEI ${imei} sudah terdaftar.`);
  const assetNo = input.assetNo?.trim() || null;
  if (assetNo && (await tx.device.findUnique({ where: { assetNo } }))) throw new WorkflowError(`No. aset ${assetNo} sudah dipakai.`);

  const vendor = await tx.vendor.findFirst();
  const install = parseDate(input.installDate);
  const warranty = parseDate(input.warrantyStart) ?? install;

  if (input.kind === "BACKUP") {
    // Stok backup milik estate, dipegang ROSIT (Q60-b).
    const estate = await tx.estate.findUnique({ where: { code: (input.estateCode ?? "").trim().toUpperCase() }, include: { region: true } });
    if (!estate) throw new WorkflowError(`Estate "${input.estateCode ?? ""}" tidak ditemukan (unit backup wajib punya estate pemilik).`);
    if (actor.role === "ROSIT" && !actor.regions.some((r) => r.id === estate.regionId)) throw new WorkflowError(`Estate ${estate.code} bukan wilayah Anda.`);
    const d = await tx.device.create({
      data: {
        imei, assetNo, kind: "BACKUP", status: "BACKUP", backupCode: await nextBackupCode(tx, estate.code),
        backupEstateId: estate.id, backupRegionId: estate.regionId,
        vendorId: vendor?.id, installDate: install, warrantyStart: warranty,
      },
    });
    await tx.deviceEvent.create({ data: { deviceId: d.id, description: `Ditambahkan ke stok backup estate ${estate.code} (dipegang ROSIT ${estate.region.code}) oleh ${actor.name}.` } });
    return d;
  }

  const estate = await tx.estate.findUnique({ where: { code: (input.estateCode ?? "").trim().toUpperCase() } });
  if (!estate) throw new WorkflowError(`Estate "${input.estateCode ?? ""}" tidak ditemukan.`);
  const d = await tx.device.create({
    data: {
      imei, assetNo, kind: "OPERASIONAL", status: "AKTIF", ownerEstateId: estate.id, userEstateId: estate.id,
      pemanen: input.pemanen?.trim() || null, division: input.division?.trim().toUpperCase() || null, vendorId: vendor?.id, installDate: install, warrantyStart: warranty,
    },
  });
  await tx.deviceEvent.create({ data: { deviceId: d.id, occurredAt: install ?? new Date(), description: `Instalasi ${estate.code} · perangkat aktif.` } });
  return d;
}

export async function createDevice(actor: CurrentUser, input: NewDeviceInput) {
  requireRole(actor, ["OPTR"]);
  return prisma.$transaction((tx) => createDeviceTx(tx, actor, input));
}

/** ROSIT / OPTR menambah unit backup ke stok sebuah estate. */
export async function addBackupUnit(actor: CurrentUser, input: { imei: string; estateCode: string; assetNo?: string; warrantyStart?: string }) {
  requireRole(actor, ["ROSIT", "OPTR"]);
  return prisma.$transaction((tx) =>
    createDeviceTx(tx, actor, { imei: input.imei, assetNo: input.assetNo, kind: "BACKUP", estateCode: input.estateCode, warrantyStart: input.warrantyStart, installDate: input.warrantyStart }),
  );
}

/**
 * Import CSV. Header (urutan bebas, pemisah koma atau titik koma):
 * imei, no_aset, jenis (OPERASIONAL/BACKUP), estate, divisi, region, pemanen, tgl_install, tgl_garansi
 */
export async function importDevices(actor: CurrentUser, csv: string): Promise<{ created: number; errors: string[] }> {
  requireRole(actor, ["OPTR"]);
  const lines = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new WorkflowError("File CSV kosong atau tidak punya baris data.");
  const sep = lines[0].includes(";") ? ";" : ",";
  const header = lines[0].split(sep).map((h) => h.trim().toLowerCase());
  const col = (row: string[], ...names: string[]) => {
    for (const n of names) {
      const i = header.indexOf(n);
      if (i >= 0) return row[i]?.trim().replace(/^"|"$/g, "") ?? "";
    }
    return "";
  };
  if (!header.includes("imei")) throw new WorkflowError("Kolom 'imei' wajib ada di baris pertama.");

  let created = 0;
  const errors: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = lines[i].split(sep);
    const kind = col(row, "jenis", "kind").toUpperCase() === "BACKUP" ? "BACKUP" : "OPERASIONAL";
    try {
      await prisma.$transaction((tx) =>
        createDeviceTx(tx, actor, {
          imei: col(row, "imei"),
          assetNo: col(row, "no_aset", "asset", "assetno"),
          kind,
          estateCode: col(row, "estate"),
          regionCode: col(row, "region"),
          pemanen: col(row, "pemanen"),
          division: col(row, "divisi", "division"),
          installDate: col(row, "tgl_install", "install"),
          warrantyStart: col(row, "tgl_garansi", "garansi"),
        }),
      );
      created++;
    } catch (e) {
      errors.push(`Baris ${i + 1}: ${e instanceof WorkflowError ? e.message : "gagal disimpan"}`);
    }
  }
  return { created, errors };
}

/** OPTR memutuskan nasib IMEI lama yang digantikan vendor. */
export async function decideReplacedDevice(actor: CurrentUser, deviceId: string, decision: "STOK" | "AFKIR" | "HILANG") {
  requireRole(actor, ["OPTR"]);
  await prisma.$transaction(async (tx) => {
    const d = await tx.device.findUnique({ where: { id: deviceId }, include: { ownerEstate: true, userEstate: true } });
    if (!d || d.status !== "DIGANTI_MENUNGGU") throw new WorkflowError("Perangkat tidak dalam status menunggu keputusan.");
    if (decision === "STOK") {
      // Unit hasil perbaikan masuk stok backup milik estate asalnya (dipegang ROSIT).
      const est = d.userEstate ?? d.ownerEstate;
      if (!est) throw new WorkflowError("Estate asal perangkat tidak diketahui.");
      const code = await nextBackupCode(tx, est.code);
      await tx.device.update({
        where: { id: d.id },
        data: { kind: "BACKUP", status: "BACKUP", backupCode: code, backupEstateId: est.id, backupRegionId: est.regionId, ownerEstateId: null, userEstateId: null, pemanen: null },
      });
      await tx.deviceEvent.create({ data: { deviceId: d.id, description: `OPTR: unit hasil perbaikan masuk stok backup sebagai ${code}.` } });
    } else {
      await tx.device.update({ where: { id: d.id }, data: { status: decision } });
      await tx.deviceEvent.create({ data: { deviceId: d.id, description: `OPTR: unit ditandai ${decision === "AFKIR" ? "afkir / rusak total" : "hilang"}.` } });
    }
  });
}

/** ROSIT (atau OPTR) meminjamkan unit backup ke estate di region yang sama. */
export async function sendBackup(actor: CurrentUser, input: { deviceId: string; estateId: string; caseId?: string; reference?: string }) {
  requireRole(actor, ["ROSIT", "OPTR"]);
  return prisma.$transaction(async (tx) => {
    const d = await tx.device.findFirst({ where: { AND: [{ id: input.deviceId }, deviceScope(actor)] }, include: { loans: { where: { returnedAt: null } } } });
    if (!d || d.kind !== "BACKUP" || d.status !== "BACKUP") throw new WorkflowError("Unit backup tidak ditemukan.");
    if (d.loans.length) throw new WorkflowError(`${d.backupCode} sedang dipinjam.`);
    const estate = await tx.estate.findUnique({ where: { id: input.estateId } });
    if (!estate || estate.regionId !== d.backupRegionId) throw new WorkflowError("Estate tujuan harus berada di region yang sama dengan stok backup.");
    // Q60-b: yang dikirim harus backup milik estate tsb (pindahkan dulu bila dari estate lain).
    if (d.backupEstateId && d.backupEstateId !== estate.id) throw new WorkflowError(`${d.backupCode} adalah stok estate lain. Pindahkan dulu ke ${estate.code}.`);
    let caseNumber = "";
    if (input.caseId) {
      const c = await tx.case.findUnique({ where: { id: input.caseId } });
      if (!c || c.estateId !== estate.id) throw new WorkflowError("Kasus terkait harus dari estate tujuan.");
      caseNumber = c.number;
    }
    const loan = await tx.backupLoan.create({
      data: { deviceId: d.id, estateId: estate.id, caseId: input.caseId || null, reference: input.reference?.trim() || null },
    });
    await tx.deviceEvent.create({
      data: { deviceId: d.id, caseId: input.caseId || null, description: `Dipinjamkan ke ${estate.code}${caseNumber ? ` untuk ${caseNumber}` : ""} oleh ${actor.name}.` },
    });
    if (input.caseId) {
      await tx.activityLog.create({
        data: { caseId: input.caseId, actorId: actor.id, role: actor.role, stage: (await tx.case.findUniqueOrThrow({ where: { id: input.caseId } })).stage, description: `GPS backup ${d.backupCode} (${d.imei}) dikirim ke ${estate.code}.` },
      });
    }
    return { loan, code: d.backupCode ?? d.imei, estate: estate.code };
  });
}

export async function returnBackup(actor: CurrentUser, loanId: string) {
  requireRole(actor, ["ROSIT", "OPTR"]);
  return prisma.$transaction(async (tx) => {
    const loan = await tx.backupLoan.findUnique({ where: { id: loanId }, include: { device: true, estate: true } });
    if (!loan || loan.returnedAt) throw new WorkflowError("Peminjaman tidak ditemukan atau sudah dikembalikan.");
    if (actor.role === "ROSIT" && !actor.regions.some((r) => r.id === loan.device.backupRegionId)) throw new WorkflowError("Bukan stok region Anda.");
    await tx.backupLoan.update({ where: { id: loan.id }, data: { returnedAt: new Date() } });
    await tx.deviceEvent.create({ data: { deviceId: loan.deviceId, caseId: loan.caseId, description: `Kembali dari ${loan.estate.code} ke stok backup (dipegang ROSIT).` } });
    return { code: loan.device.backupCode ?? loan.device.imei };
  });
}

export type DeviceEditInput = { assetNo?: string; division?: string; installDate?: string; warrantyStart?: string };

/** OPTR melengkapi data perangkat (mis. tanggal beli dari data aset). */
export async function updateDevice(actor: CurrentUser, deviceId: string, input: DeviceEditInput) {
  requireRole(actor, ["OPTR"]);
  await prisma.$transaction(async (tx) => {
    const d = await tx.device.findUnique({ where: { id: deviceId } });
    if (!d) throw new WorkflowError("Perangkat tidak ditemukan.");
    const assetNo = input.assetNo?.trim() || null;
    if (assetNo && assetNo !== d.assetNo && (await tx.device.findUnique({ where: { assetNo } }))) throw new WorkflowError(`No. aset ${assetNo} sudah dipakai perangkat lain.`);
    const installDate = input.installDate ? parseDate(input.installDate) : null;
    const warrantyStart = input.warrantyStart ? parseDate(input.warrantyStart) : null;
    if (input.installDate && !installDate) throw new WorkflowError("Tanggal install tidak valid.");
    if (input.warrantyStart && !warrantyStart) throw new WorkflowError("Tanggal beli / mulai garansi tidak valid.");
    await tx.device.update({
      where: { id: d.id },
      data: { assetNo, division: input.division?.trim().toUpperCase() || null, installDate, warrantyStart },
    });
    const changes = [
      assetNo !== d.assetNo && `No. aset: ${d.assetNo ?? "-"} → ${assetNo ?? "-"}`,
      (warrantyStart?.getTime() ?? null) !== (d.warrantyStart?.getTime() ?? null) && `tanggal garansi diisi/diubah`,
      (installDate?.getTime() ?? null) !== (d.installDate?.getTime() ?? null) && `tanggal install diisi/diubah`,
    ].filter(Boolean);
    if (changes.length) await tx.deviceEvent.create({ data: { deviceId: d.id, description: `OPTR (${actor.name}) memperbarui data: ${changes.join(", ")}.` } });
  });
}

/** Pindahkan unit backup ke stok estate lain di region yang sama (Q64). */
export async function moveBackup(actor: CurrentUser, deviceId: string, estateId: string) {
  requireRole(actor, ["ROSIT", "OPTR"]);
  return prisma.$transaction(async (tx) => {
    const d = await tx.device.findFirst({ where: { AND: [{ id: deviceId }, deviceScope(actor)] }, include: { loans: { where: { returnedAt: null } }, backupEstate: true } });
    if (!d || d.kind !== "BACKUP") throw new WorkflowError("Unit backup tidak ditemukan.");
    if (d.loans.length) throw new WorkflowError(`${d.backupCode} sedang dipinjam, catat kembali dulu.`);
    const to = await tx.estate.findUnique({ where: { id: estateId } });
    if (!to || to.regionId !== d.backupRegionId) throw new WorkflowError("Hanya bisa dipindah ke estate di region yang sama.");
    if (to.id === d.backupEstateId) throw new WorkflowError(`Unit sudah milik ${to.code}.`);
    const code = await nextBackupCode(tx, to.code);
    await tx.device.update({ where: { id: d.id }, data: { backupEstateId: to.id, backupCode: code } });
    await tx.deviceEvent.create({ data: { deviceId: d.id, description: `Stok backup dipindah dari ${d.backupEstate?.code ?? "-"} ke ${to.code} (${d.backupCode} -> ${code}) oleh ${actor.name}.` } });
    return { code, estate: to.code };
  });
}
