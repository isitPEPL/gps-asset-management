import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { CurrentUser } from "./session";
import { caseScope } from "./session";
import { ROLE_LABEL } from "./roles";
import { STAGE_LABEL, TRANSITIONS, WorkflowError, actionAllowed, nextStage, type Action, type Stage } from "./workflow";
import { swapBackupTx, toRositStockTx } from "./device-service";
import { validateStep, type StepPayload } from "./stage-forms";
import { WARRANTY_LABEL } from "./checklists";

type Tx = Prisma.TransactionClient;

/** Nomor kasus GPS-{tahun}-{urut 3 digit}, urut global per tahun. */
async function nextCaseNumber(tx: Tx, now: Date): Promise<{ number: string; year: number; seq: number }> {
  const year = now.getFullYear();
  const last = await tx.case.findFirst({ where: { year }, orderBy: { seq: "desc" }, select: { seq: true } });
  const seq = (last?.seq ?? 0) + 1;
  return { number: `GPS-${year}-${String(seq).padStart(3, "0")}`, year, seq };
}

function fmtDate(d: Date) {
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
}

/** Dipanggil saat Asisten Kebun menekan "Periksa IMEI" di Buat Laporan. */
export async function startCase(user: CurrentUser, imei: string): Promise<{ caseId: string }> {
  if (user.role !== "ASISTEN_KEBUN" || !user.estate) throw new WorkflowError("Hanya Asisten Kebun yang dapat membuat laporan.");
  const device = await prisma.device.findUnique({ where: { imei: imei.trim() } });
  if (!device) throw new WorkflowError("IMEI tidak ditemukan di Database GPS.");
  if (device.userEstateId !== user.estate.id && device.ownerEstateId !== user.estate.id) {
    throw new WorkflowError(`Perangkat ini tidak terdaftar di estate ${user.estate.code}.`);
  }
  if (user.division && device.division !== user.division.code) {
    throw new WorkflowError(`Perangkat ini bukan milik Divisi ${user.division.code}.`);
  }
  const open = await prisma.case.findFirst({
    where: { deviceId: device.id, stage: { notIn: ["SELESAI", "SELESAI_DI_ESTATE"] } },
    select: { id: true, number: true },
  });
  if (open) return { caseId: open.id }; // lanjutkan kasus/draft yang sudah ada

  const estate = user.estate;
  const created = await prisma.$transaction(async (tx) => {
    const n = await nextCaseNumber(tx, new Date());
    const c = await tx.case.create({
      data: {
        ...n,
        deviceId: device.id,
        estateId: estate.id,
        regionId: estate.region.id,
        reporterId: user.id,
        pemanen: device.pemanen,
      },
    });
    await tx.activityLog.create({
      data: { caseId: c.id, actorId: user.id, role: user.role, stage: "PENGECEKAN_AWAL", description: `Draft ${c.number} dibuat untuk IMEI ${device.imei}.` },
    });
    return c;
  });
  return { caseId: created.id };
}

/** Ambil kasus jika user berhak melihatnya. */
export async function getCaseForUser(user: CurrentUser, caseId: string) {
  return prisma.case.findFirst({
    where: { AND: [{ id: caseId }, caseScope(user)] },
    include: {
      device: { include: { vendor: true, ownerEstate: true } },
      replacementDevice: true,
      swapDevice: true,
      estate: true,
      region: true,
      reporter: true,
      steps: { include: { actor: true, attachments: true }, orderBy: { submittedAt: "asc" } },
      logs: { include: { actor: true }, orderBy: { createdAt: "asc" } },
      attachments: { orderBy: { createdAt: "asc" } },
      backupLoans: { where: { returnedAt: null }, include: { device: true } },
    },
  });
}
export type CaseDetail = NonNullable<Awaited<ReturnType<typeof getCaseForUser>>>;

/** Pastikan user adalah pemegang tahap aktif (role + wilayah). */
async function loadOwnedCase(user: CurrentUser, caseId: string) {
  const c = await getCaseForUser(user, caseId);
  if (!c) throw new WorkflowError("Kasus tidak ditemukan atau bukan wilayah Anda.");
  return c;
}

export async function saveDraft(user: CurrentUser, caseId: string, payload: StepPayload) {
  const c = await loadOwnedCase(user, caseId);
  const stage = c.stage as Stage;
  if (TRANSITIONS[stage] === undefined) throw new WorkflowError("Kasus sudah selesai.");
  nextStageOwnerCheck(stage, user);
  await prisma.case.update({ where: { id: c.id }, data: { draftData: payload as unknown as Prisma.InputJsonValue } });
}

function nextStageOwnerCheck(stage: Stage, user: CurrentUser) {
  const actions = Object.keys(TRANSITIONS[stage] ?? {}) as Action[];
  if (actions.length === 0) throw new WorkflowError("Kasus sudah selesai.");
  nextStage(stage, actions[0], user.role); // melempar bila role bukan pemilik tahap
}

/**
 * Submit isian tahap aktif dan pindahkan kasus ke tahap berikutnya.
 * Semua efek samping (status perangkat, riwayat, penggantian IMEI, lampiran, log) terjadi di sini dalam 1 transaksi.
 */
export async function submitStep(user: CurrentUser, caseId: string, action: Action, payload: StepPayload): Promise<{ stage: Stage }> {
  const c = await loadOwnedCase(user, caseId);
  const stage = c.stage as Stage;
  const to = nextStage(stage, action, user.role);
  if (!actionAllowed(action, !!c.swapDeviceId)) {
    throw new WorkflowError(c.swapDeviceId ? "Pemanen sudah memakai backup estate, unit ini masuk stok backup ROSIT." : "Aksi ini hanya untuk kasus yang sudah diganti backup estate.");
  }

  const errors = validateStep(stage, action, payload, { existingPhotos: 0, hasReplacement: !!c.replacementDeviceId });
  if (errors.length) throw new WorkflowError(errors.join(" "));

  for (const a of payload.attachments) {
    if (!a.path.startsWith(`cases/${c.id}/`)) throw new WorkflowError("Lampiran tidak valid.");
  }

  const now = new Date();
  const label = TRANSITIONS[stage]![action]!.label;

  await prisma.$transaction(async (tx) => {
    const step = await tx.caseStep.create({
      data: {
        caseId: c.id,
        stage,
        actorId: user.id,
        action,
        checklist: payload.checklist as Prisma.InputJsonValue,
        notes: payload.notes || null,
        data: payload.data as Prisma.InputJsonValue,
      },
    });
    if (payload.attachments.length) {
      await tx.attachment.createMany({
        data: payload.attachments.map((a) => ({ ...a, caseId: c.id, stepId: step.id, uploadedById: user.id })),
      });
    }

    const caseUpdate: Prisma.CaseUpdateInput = { stage: to, draftData: Prisma.DbNull };
    let description = `${STAGE_LABEL[stage]}: ${label}.`;
    const deviceEvent = (deviceId: string, text: string) =>
      tx.deviceEvent.create({ data: { deviceId, caseId: c.id, occurredAt: now, description: text } });

    switch (action) {
      case "RESOLVE_AT_ESTATE":
        caseUpdate.isDraft = false;
        caseUpdate.closedAt = now;
        description = `Masalah teratasi di estate saat pengecekan awal. Kasus ditutup.`;
        await deviceEvent(c.deviceId, `${c.number}: gangguan teratasi di estate (pengecekan awal).`);
        break;
      case "SEND_TO_ROSIT":
        caseUpdate.isDraft = false;
        caseUpdate.pemanen = String(payload.data.pemanen);
        caseUpdate.damageType = String(payload.data.damageType);
        caseUpdate.chronology = String(payload.data.chronology);
        caseUpdate.reportedAt = now;
        description = `Berita Acara dikirim ke ROSIT. Kerusakan: ${payload.data.damageType}.`;
        await tx.device.update({ where: { id: c.deviceId }, data: { status: "REPAIR" } });
        await deviceEvent(c.deviceId, `Laporan ${c.number} dibuat · Aktif → Repair.`);
        // Q65: Asisten langsung mengganti dengan backup estate (opsional).
        if (typeof payload.data.swapBackupId === "string" && payload.data.swapBackupId && !c.swapDeviceId) {
          await tx.case.update({ where: { id: c.id }, data: { pemanen: String(payload.data.pemanen) } });
          const r = await swapBackupTx(tx, user, c.id, payload.data.swapBackupId);
          description += ` Pemanen langsung memakai backup estate ${r.code}.`;
        }
        break;
      case "SEND_TO_VENDOR":
        await deviceEvent(c.deviceId, `OPTR: pemeriksaan ulang, dikirim ke vendor.`);
        break;
      case "SEND_TO_OPTR":
        if (stage === "PERBAIKAN_VENDOR") {
          const ws = payload.data.warrantyStatus as keyof typeof WARRANTY_LABEL;
          // Putaran ulang setelah QC tidak lolos: bila unit pengganti sudah tercatat, hasil tidak diubah.
          const outcome = c.replacementDeviceId ? c.outcome : (String(payload.data.outcome) as "KEMBALI" | "BEREDAR" | "BARU");
          const OUTCOME_LABEL = { KEMBALI: "GPS Kembali (unit sama)", BEREDAR: "GPS Beredar (unit stok region)", BARU: "Penggantian unit baru" };
          caseUpdate.damageCategory = String(payload.data.damageCategory);
          caseUpdate.warrantyStatus = ws;
          caseUpdate.outcome = outcome;
          caseUpdate.repairCost = ws === "COVER" ? null : Math.round(Number(payload.data.repairCost));
          // Pembebanan biaya mengikuti foto flow warranty:
          //  Kembali → estate pemilik · Beredar → estate pengguna terakhir · Penggantian → estate kasus.
          const costEstate =
            outcome === "KEMBALI" ? (c.device.ownerEstateId ?? c.estateId)
            : outcome === "BEREDAR" ? (c.device.userEstateId ?? c.estateId)
            : c.estateId;
          caseUpdate.costEstateId = ws === "COVER" ? null : costEstate;
          description = `Perbaikan vendor selesai · ${WARRANTY_LABEL[ws]} · ${outcome ? OUTCOME_LABEL[outcome] : "-"}. RCA: ${payload.data.rca}`;

          const replImei = typeof payload.data.replacementImei === "string" ? payload.data.replacementImei.trim() : "";
          if (!c.replacementDeviceId && (outcome === "BEREDAR" || outcome === "BARU")) {
            const assetNo = c.device.assetNo;
            const existing = await tx.device.findUnique({ where: { imei: replImei }, include: { loans: { where: { returnedAt: null } } } });
            let replId: string;
            if (outcome === "BARU") {
              if (existing) throw new WorkflowError(`IMEI ${replImei} sudah terdaftar. Untuk unit baru gunakan IMEI yang belum terdaftar, atau pilih "Kirim unit dari stok region".`);
              const repl = await tx.device.create({
                data: {
                  imei: replImei, assetNo, status: "REPAIR", ownerEstateId: c.estateId, userEstateId: c.estateId,
                  pemanen: c.device.pemanen, vendorId: c.device.vendorId,
                  warrantyStart: now, // unit baru: garansi baru 1 tahun
                  replacesId: c.deviceId,
                },
              });
              replId = repl.id;
              await deviceEvent(repl.id, `Unit baru pengganti ${c.device.imei} (${c.number}). Garansi mulai ${fmtDate(now)}.`);
            } else if (existing) {
              // Beredar: unit dari stok region yang sama, garansi tetap melekat pada unit.
              if (existing.kind !== "BACKUP" || existing.status !== "BACKUP" || existing.backupRegionId !== c.regionId) {
                throw new WorkflowError(`IMEI ${replImei} bukan unit stok di region kasus ini.`);
              }
              if (existing.loans.length) throw new WorkflowError(`IMEI ${replImei} sedang dipinjamkan ROSIT ke estate lain.`);
              await tx.device.update({ where: { id: c.deviceId }, data: { assetNo: null } });
              await tx.device.update({
                where: { id: existing.id },
                data: {
                  kind: "OPERASIONAL", status: "REPAIR", backupCode: null, backupRegionId: null, assetNo,
                  ownerEstateId: c.estateId, userEstateId: c.estateId, pemanen: c.device.pemanen, replacesId: c.deviceId,
                },
              });
              replId = existing.id;
              await deviceEvent(existing.id, `Keluar dari stok region (${existing.backupCode ?? "-"}) sebagai pengganti ${c.device.imei} untuk ${c.number}.`);
            } else {
              // Belum terdaftar → diperlakukan sebagai unit baru (keputusan Q44).
              const repl = await tx.device.create({
                data: {
                  imei: replImei, assetNo, status: "REPAIR", ownerEstateId: c.estateId, userEstateId: c.estateId,
                  pemanen: c.device.pemanen, vendorId: c.device.vendorId, warrantyStart: now, replacesId: c.deviceId,
                },
              });
              replId = repl.id;
              await deviceEvent(repl.id, `Unit pengganti ${c.device.imei} (${c.number}); belum terdaftar sebelumnya, dicatat sebagai unit baru.`);
            }
            await tx.device.update({ where: { id: c.deviceId }, data: { assetNo: null, status: "DIGANTI_MENUNGGU" } });
            caseUpdate.replacementDevice = { connect: { id: replId } };
            await deviceEvent(c.deviceId, `Diganti vendor dengan IMEI ${replImei} (${outcome ? OUTCOME_LABEL[outcome] : "-"}). No. aset ${assetNo ?? "-"} dipindah. Status menunggu keputusan OPTR.`);
            description += ` Unit ke estate: IMEI ${replImei}.`;
          } else if (!c.replacementDeviceId) {
            await deviceEvent(c.deviceId, `Vendor: diperbaiki, unit yang sama kembali ke estate. ${WARRANTY_LABEL[ws]}. ${payload.data.rca}`);
          }
        }
        break;
      case "TO_STOCK": {
        // Q67: pemanen sudah memakai backup estate → unit hasil perbaikan masuk stok backup ROSIT.
        const activeId = c.replacementDeviceId ?? c.deviceId;
        caseUpdate.closedAt = now;
        const code = await toRositStockTx(tx, activeId, c.regionId, c.id, c.number);
        description = `Unit ${c.replacementDevice?.imei ?? c.device.imei} masuk stok backup ROSIT sebagai ${code}. Kasus selesai.`;
        break;
      }
      case "QC_PASS":
        await deviceEvent(c.replacementDeviceId ?? c.deviceId, `QC OPTR lolos.`);
        break;
      case "QC_FAIL":
        description = `QC tidak lolos, dikembalikan ke vendor. ${payload.notes}`;
        break;
      case "CLOSE": {
        const activeId = c.replacementDeviceId ?? c.deviceId;
        caseUpdate.closedAt = now;
        await tx.device.update({
          where: { id: activeId },
          data: { status: "AKTIF", ...(c.replacementDeviceId ? { installDate: now } : {}) },
        });
        await deviceEvent(activeId, `${c.number} ditutup · Repair → Aktif. Diterima ${payload.data.receivedBy}.`);
        description = `Unit diterima ${payload.data.receivedBy} dan kasus ditutup.`;
        // Backup ROSIT yang dipinjamkan untuk kasus ini otomatis kembali ke stok.
        const loans = await tx.backupLoan.findMany({ where: { caseId: c.id, returnedAt: null }, include: { device: true } });
        for (const loan of loans) {
          await tx.backupLoan.update({ where: { id: loan.id }, data: { returnedAt: now } });
          await deviceEvent(loan.deviceId, `Kembali ke stok ROSIT setelah ${c.number} ditutup.`);
          description += ` Backup ${loan.device.backupCode ?? loan.device.imei} dikembalikan ke ROSIT.`;
        }
        break;
      }
    }

    await tx.case.update({ where: { id: c.id }, data: caseUpdate });
    await tx.activityLog.create({
      data: { caseId: c.id, actorId: user.id, role: user.role, stage, description: `${description}${payload.notes && action !== "QC_FAIL" ? ` Catatan: ${payload.notes}` : ""}` },
    });
  });

  return { stage: to };
}

export function roleName(role: string) {
  return ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role;
}
