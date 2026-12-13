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

/** Tahap kasus aktif di mana GPS pemanen sedang rusak (dipakai daftar "belum diganti backup"). */
export const NEEDS_BACKUP_STAGES = ["VERIFIKASI_ROSIT", "PEMERIKSAAN_OPTR", "PERBAIKAN_VENDOR", "QC_OPTR", "ROSIT_PASCA_QC"] as const;

function requireRole(user: CurrentUser, roles: CurrentUser["role"][]) {
  if (!roles.includes(user.role)) throw new WorkflowError("Anda tidak berhak melakukan tindakan ini.");
}

/** Kode backup per lokasi: BCK-SBNE-001 (backup estate) atau BCK-JAMBI1-001 (stok ROSIT region). */
async function nextBackupCode(tx: Tx, locationCode: string): Promise<string> {
  const prefix = `BCK-${locationCode.replace(/\s+/g, "").toUpperCase()}-`;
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
    // Flow stok senior: backup bisa disimpan di estate (dipegang Asisten) atau di stok ROSIT region.
    const estateCode = (input.estateCode ?? "").trim().toUpperCase();
    if (estateCode) {
      const estate = await tx.estate.findUnique({ where: { code: estateCode }, include: { region: true } });
      if (!estate) throw new WorkflowError(`Estate "${estateCode}" tidak ditemukan.`);
      if (actor.role === "ROSIT" && !actor.regions.some((r) => r.id === estate.regionId)) throw new WorkflowError(`Estate ${estate.code} bukan wilayah Anda.`);
      const d = await tx.device.create({
        data: {
          imei, assetNo, kind: "BACKUP", status: "BACKUP", backupCode: await nextBackupCode(tx, estate.code),
          backupEstateId: estate.id, backupRegionId: estate.regionId,
          vendorId: vendor?.id, installDate: install, warrantyStart: warranty,
        },
      });
      await tx.deviceEvent.create({ data: { deviceId: d.id, description: `Ditambahkan sebagai backup di estate ${estate.code} oleh ${actor.name}.` } });
      return d;
    }
    const region = await tx.region.findUnique({ where: { code: (input.regionCode ?? "").trim().toUpperCase() } });
    if (!region) throw new WorkflowError(`Isi estate (backup estate) atau region (stok ROSIT) untuk unit backup.`);
    if (actor.role === "ROSIT" && !actor.regions.some((r) => r.id === region.id)) throw new WorkflowError(`Region ${region.code} bukan wilayah Anda.`);
    const d = await tx.device.create({
      data: {
        imei, assetNo, kind: "BACKUP", status: "BACKUP", backupCode: await nextBackupCode(tx, region.code),
        backupRegionId: region.id, vendorId: vendor?.id, installDate: install, warrantyStart: warranty,
      },
    });
    await tx.deviceEvent.create({ data: { deviceId: d.id, description: `Ditambahkan ke stok backup ROSIT ${region.code} oleh ${actor.name}.` } });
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
  await tx.deviceEvent.create({ data: { deviceId: d.id, occurredAt: install ?? new Date(), description: `Instalasi ${estate.code} · perangkat aktif. Didaftarkan oleh ${actor.name}.` } });
  return d;
}

/** OPTR mendaftarkan GPS untuk estate mana pun; KTU hanya untuk estatenya sendiri, langsung aktif. */
export async function createDevice(actor: CurrentUser, input: NewDeviceInput) {
  requireRole(actor, ["OPTR", "KTU"]);
  if (actor.role === "KTU") {
    if (!actor.estate) throw new WorkflowError("Akun KTU belum dihubungkan ke estate.");
    if (!input.warrantyStart) throw new WorkflowError("Tanggal beli wajib diisi.");
    if (input.kind === "OPERASIONAL" && !input.pemanen?.trim()) throw new WorkflowError("Pemanen wajib diisi.");
    input = { ...input, estateCode: actor.estate.code, regionCode: undefined, installDate: undefined };
  }
  return prisma.$transaction((tx) => createDeviceTx(tx, actor, input));
}

/** ROSIT / OPTR menambah unit backup: ke backup sebuah estate, atau ke stok ROSIT region. */
export async function addBackupUnit(actor: CurrentUser, input: { imei: string; estateCode?: string; regionCode?: string; assetNo?: string; warrantyStart?: string }) {
  requireRole(actor, ["ROSIT", "OPTR"]);
  return prisma.$transaction((tx) =>
    createDeviceTx(tx, actor, { imei: input.imei, assetNo: input.assetNo, kind: "BACKUP", estateCode: input.estateCode, regionCode: input.regionCode, warrantyStart: input.warrantyStart, installDate: input.warrantyStart }),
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
      // Unit hasil perbaikan masuk stok backup ROSIT di region asalnya (flow stok senior).
      const est = d.userEstate ?? d.ownerEstate;
      if (!est) throw new WorkflowError("Estate asal perangkat tidak diketahui.");
      const region = await tx.region.findUniqueOrThrow({ where: { id: est.regionId } });
      const code = await nextBackupCode(tx, region.code);
      await tx.device.update({
        where: { id: d.id },
        data: { kind: "BACKUP", status: "BACKUP", backupCode: code, backupEstateId: null, backupRegionId: region.id, ownerEstateId: null, userEstateId: null, pemanen: null },
      });
      await tx.deviceEvent.create({ data: { deviceId: d.id, description: `OPTR: unit hasil perbaikan masuk stok backup ROSIT ${region.code} sebagai ${code}.` } });
    } else {
      await tx.device.update({ where: { id: d.id }, data: { status: decision } });
      await tx.deviceEvent.create({ data: { deviceId: d.id, description: `OPTR: unit ditandai ${decision === "AFKIR" ? "afkir / rusak total" : "hilang"}.` } });
    }
  });
}

/** Data lama: catat kembali unit yang dulu dipinjamkan (model pinjaman sebelum flow stok senior). */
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

/**
 * ROSIT memindahkan unit backup di region-nya:
 *  - stok ROSIT → backup estate (isi ulang backup estate, flow senior ±H+3)
 *  - backup estate → estate lain / kembali ke stok ROSIT (Q64, sementara)
 */
export async function moveBackup(actor: CurrentUser, deviceId: string, estateId: string | null) {
  requireRole(actor, ["ROSIT", "OPTR"]);
  return prisma.$transaction((tx) => moveBackupTx(tx, actor, deviceId, estateId));
}

/** Isi ulang backup: beberapa unit sekaligus ke satu estate. Semua berhasil atau tidak sama sekali. */
export async function moveBackupMany(actor: CurrentUser, deviceIds: string[], estateId: string) {
  requireRole(actor, ["ROSIT", "OPTR"]);
  const ids = [...new Set(deviceIds)];
  if (!ids.length) throw new WorkflowError("Pilih minimal satu unit.");
  if (ids.length > 50) throw new WorkflowError("Maksimal 50 unit sekali kirim.");
  return prisma.$transaction(
    async (tx) => {
      let target = "";
      for (const id of ids) ({ target } = await moveBackupTx(tx, actor, id, estateId));
      return { count: ids.length, target };
    },
    { timeout: 60_000 },
  );
}

async function moveBackupTx(tx: Tx, actor: CurrentUser, deviceId: string, estateId: string | null) {
    const d = await tx.device.findFirst({
      where: { AND: [{ id: deviceId }, deviceScope(actor)] },
      include: { loans: { where: { returnedAt: null } }, backupEstate: true, backupRegion: true },
    });
    if (!d || d.kind !== "BACKUP" || d.status !== "BACKUP" || !d.backupRegion) throw new WorkflowError("Unit backup tidak ditemukan di stok region.");
    if (d.loans.length) throw new WorkflowError(`${d.backupCode} masih tercatat dipinjam, catat kembali dulu.`);
    const from = d.backupEstate ? `backup ${d.backupEstate.code}` : `stok ROSIT ${d.backupRegion.code}`;
    if (!estateId) {
      if (!d.backupEstateId) throw new WorkflowError("Unit sudah berada di stok ROSIT.");
      const code = await nextBackupCode(tx, d.backupRegion.code);
      await tx.device.update({ where: { id: d.id }, data: { backupEstateId: null, backupCode: code } });
      await tx.deviceEvent.create({ data: { deviceId: d.id, description: `Ditarik dari ${from} ke stok ROSIT ${d.backupRegion.code} (${d.backupCode} → ${code}) oleh ${actor.name}.` } });
      return { code, target: `stok ROSIT ${d.backupRegion.code}` };
    }
    const to = await tx.estate.findUnique({ where: { id: estateId } });
    if (!to || to.regionId !== d.backupRegionId) throw new WorkflowError("Hanya bisa dikirim ke estate di region yang sama.");
    if (to.id === d.backupEstateId) throw new WorkflowError(`Unit sudah menjadi backup ${to.code}.`);
    const code = await nextBackupCode(tx, to.code);
    await tx.device.update({ where: { id: d.id }, data: { backupEstateId: to.id, backupCode: code } });
    await tx.deviceEvent.create({ data: { deviceId: d.id, description: `Dikirim dari ${from} menjadi backup ${to.code} (${d.backupCode} → ${code}) oleh ${actor.name}.` } });
    return { code, target: `backup ${to.code}` };
}

/**
 * Q65/Q66: Asisten langsung mengganti GPS rusak dengan backup estate (permanen).
 * Unit backup menjadi GPS pemanen; GPS rusak tetap jalan di kasus dan nanti masuk stok ROSIT (Q67).
 */
export async function swapBackupTx(tx: Tx, actor: CurrentUser, caseId: string, unitId: string) {
  const c = await tx.case.findUnique({ where: { id: caseId }, include: { device: true, estate: true } });
  if (!c) throw new WorkflowError("Kasus tidak ditemukan.");
  if (c.swapDeviceId) throw new WorkflowError(`${c.number} sudah diganti dengan backup estate.`);
  if (["SELESAI", "SELESAI_DI_ESTATE"].includes(c.stage)) throw new WorkflowError("Kasus sudah selesai.");
  if (actor.role === "ASISTEN_KEBUN" && actor.estate?.id !== c.estateId) throw new WorkflowError("Kasus bukan estate Anda.");
  const u = await tx.device.findUnique({ where: { id: unitId }, include: { loans: { where: { returnedAt: null } } } });
  if (!u || u.kind !== "BACKUP" || u.status !== "BACKUP" || u.backupEstateId !== c.estateId || u.loans.length) {
    throw new WorkflowError(`Unit backup tidak tersedia di estate ${c.estate.code}.`);
  }
  const pemanen = c.pemanen ?? c.device.pemanen;
  const moveAsset = !u.assetNo && !!c.device.assetNo;
  if (moveAsset) await tx.device.update({ where: { id: c.deviceId }, data: { assetNo: null } });
  await tx.device.update({
    where: { id: u.id },
    data: {
      kind: "OPERASIONAL", status: "AKTIF", backupCode: null, backupEstateId: null, backupRegionId: null,
      ownerEstateId: c.estateId, userEstateId: c.estateId, pemanen, division: c.device.division, installDate: new Date(),
      ...(moveAsset ? { assetNo: c.device.assetNo } : {}),
    },
  });
  await tx.device.update({ where: { id: c.deviceId }, data: { pemanen: null } });
  await tx.case.update({ where: { id: c.id }, data: { swapDeviceId: u.id } });
  await tx.deviceEvent.create({ data: { deviceId: u.id, caseId: c.id, description: `Backup ${u.backupCode ?? ""} dipakai pemanen menggantikan IMEI ${c.device.imei} (${c.number}) · Backup → Aktif.${moveAsset ? ` No. aset ${c.device.assetNo} pindah ke unit ini.` : ""}` } });
  await tx.deviceEvent.create({ data: { deviceId: c.deviceId, caseId: c.id, description: `Diganti sementara di lapangan dengan backup estate ${u.backupCode ?? u.imei}; unit ini tidak kembali ke pemanen.` } });
  await tx.activityLog.create({ data: { caseId: c.id, actorId: actor.id, role: actor.role, stage: c.stage, description: `Pemanen langsung memakai backup estate ${u.backupCode ?? ""} (IMEI ${u.imei}). GPS rusak nanti masuk stok backup ROSIT.` } });
  return { code: u.backupCode ?? u.imei, caseNumber: c.number };
}

export async function swapBackup(actor: CurrentUser, caseId: string, unitId: string) {
  requireRole(actor, ["ASISTEN_KEBUN", "ROSIT", "OPTR"]);
  return prisma.$transaction((tx) => swapBackupTx(tx, actor, caseId, unitId));
}

/** Q67: unit dari kasus dengan swap masuk stok backup ROSIT di region kasus. */
export async function toRositStockTx(tx: Tx, deviceId: string, regionId: string, caseId: string, caseNumber: string) {
  const region = await tx.region.findUniqueOrThrow({ where: { id: regionId } });
  const code = await nextBackupCode(tx, region.code);
  await tx.device.update({
    where: { id: deviceId },
    data: { kind: "BACKUP", status: "BACKUP", backupCode: code, backupRegionId: region.id, backupEstateId: null, ownerEstateId: null, userEstateId: null, pemanen: null, division: null },
  });
  await tx.deviceEvent.create({ data: { deviceId, caseId, description: `${caseNumber} selesai · unit masuk stok backup ROSIT ${region.code} sebagai ${code}.` } });
  return code;
}

/** Q70: OPTR mencatat stok pengganti yang diterima dari vendor (belum dikirim ke ROSIT). */
export async function receiveVendorStock(actor: CurrentUser, input: { imeis: string[]; reference?: string }) {
  requireRole(actor, ["OPTR"]);
  const imeis = [...new Set(input.imeis.map((i) => i.trim()).filter(Boolean))];
  if (!imeis.length) throw new WorkflowError("Isi minimal 1 IMEI.");
  const bad = imeis.filter((i) => !/^\d{15}$/.test(i));
  if (bad.length) throw new WorkflowError(`IMEI harus 15 digit: ${bad.join(", ")}.`);
  return prisma.$transaction(async (tx) => {
    const dup = await tx.device.findMany({ where: { imei: { in: imeis } }, select: { imei: true } });
    if (dup.length) throw new WorkflowError(`IMEI sudah terdaftar: ${dup.map((d) => d.imei).join(", ")}.`);
    const vendor = await tx.vendor.findFirst();
    const now = new Date();
    const ref = input.reference?.trim() ? ` (${input.reference.trim()})` : "";
    for (const imei of imeis) {
      const d = await tx.device.create({ data: { imei, kind: "BACKUP", status: "BACKUP", vendorId: vendor?.id, warrantyStart: now } });
      await tx.deviceEvent.create({ data: { deviceId: d.id, description: `Diterima OPTR dari vendor${ref} oleh ${actor.name}. Menunggu pengecekan & kirim ke ROSIT.` } });
    }
    return imeis.length;
  });
}

/** Q70: setelah dicek, OPTR mengirim stok dari vendor ke ROSIT sebuah region. */
export async function sendStockToRosit(actor: CurrentUser, input: { deviceIds: string[]; regionId: string; reference?: string }) {
  requireRole(actor, ["OPTR"]);
  if (!input.deviceIds.length) throw new WorkflowError("Pilih minimal 1 unit.");
  return prisma.$transaction(async (tx) => {
    const region = await tx.region.findUnique({ where: { id: input.regionId } });
    if (!region) throw new WorkflowError("Region tidak ditemukan.");
    const units = await tx.device.findMany({ where: { id: { in: input.deviceIds }, kind: "BACKUP", status: "BACKUP", backupRegionId: null, backupEstateId: null } });
    if (units.length !== input.deviceIds.length) throw new WorkflowError("Sebagian unit sudah tidak ada di OPTR.");
    const ref = input.reference?.trim() ? ` · ${input.reference.trim()}` : "";
    for (const u of units) {
      const code = await nextBackupCode(tx, region.code);
      await tx.device.update({ where: { id: u.id }, data: { backupRegionId: region.id, backupCode: code } });
      await tx.deviceEvent.create({ data: { deviceId: u.id, description: `OPTR (${actor.name}) mengirim ke stok backup ROSIT ${region.code} sebagai ${code}${ref}.` } });
    }
    return { count: units.length, region: region.code };
  });
}
