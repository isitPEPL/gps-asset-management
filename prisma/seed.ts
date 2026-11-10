/**
 * Data dummy untuk prototipe (BUKAN data operasional perusahaan).
 * Jalankan: npm run db:seed   (menghapus semua data lalu mengisi ulang)
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { CHECKLISTS } from "../src/lib/checklists";
import { TRANSITIONS, STAGE_LABEL, type Action, type Stage } from "../src/lib/workflow";

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD ?? "demo12345";

const d = (s: string) => new Date(`${s}T08:00:00+07:00`);

async function reset() {
  await prisma.notification.deleteMany();
  await prisma.attachment.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.caseStep.deleteMany();
  await prisma.backupLoan.deleteMany();
  await prisma.deviceEvent.deleteMany();
  await prisma.case.deleteMany();
  await prisma.device.updateMany({ data: { replacesId: null } });
  await prisma.device.deleteMany();
  await prisma.estate.deleteMany();
  await prisma.region.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.user.deleteMany();
  await prisma.vendor.deleteMany();
}

async function createUser(u: { name: string; email: string; role: string; jabatan?: string; vendorId?: string }) {
  const id = randomUUID();
  await prisma.user.create({ data: { id, name: u.name, email: u.email, emailVerified: true, role: u.role, jabatan: u.jabatan, vendorId: u.vendorId } });
  await prisma.account.create({
    data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(PASSWORD) },
  });
  return id;
}

function defaultChecklist(stage: Stage) {
  return Object.fromEntries((CHECKLISTS[stage] ?? []).map((i) => [i.key, { checked: true, result: i.options[0].value }]));
}

async function main() {
  await reset();

  const caveo = await prisma.vendor.create({ data: { name: "CAVEO" } });

  // Users
  const optr = await createUser({ name: "Rudi Hartono", email: "optr@demo.local", role: "OPTR" });
  const rosit = await createUser({ name: "Dedi Saputra", email: "rosit@demo.local", role: "ROSIT", jabatan: "ROSIT" });
  const regmis = await createUser({ name: "Siti Rahma", email: "regmis@demo.local", role: "ROSIT", jabatan: "REGMIS" });
  const vendor = await createUser({ name: "Tim CAVEO", email: "vendor@demo.local", role: "VENDOR", vendorId: caveo.id });

  // Region & estate. ROSIT Dedi memegang 2 region (JAMBI 1 & JAMBI 2); REGMIS Siti memegang RIAU 1.
  const jambi1 = await prisma.region.create({ data: { code: "JAMBI 1", name: "Jambi 1", rositId: rosit } });
  const jambi2 = await prisma.region.create({ data: { code: "JAMBI 2", name: "Jambi 2", rositId: rosit } });
  const riau1 = await prisma.region.create({ data: { code: "RIAU 1", name: "Riau 1", rositId: regmis } });

  const estateDefs = [
    { code: "SBNE", region: jambi2.id, asisten: { name: "Budi Santoso", email: "asisten.sbne@demo.local" } },
    { code: "SBKE", region: jambi2.id, asisten: { name: "Agus Wijaya", email: "asisten.sbke@demo.local" } },
    { code: "KILE", region: jambi2.id, asisten: { name: "Rina Wulandari", email: "asisten.kile@demo.local" } },
    { code: "MRBE", region: jambi1.id, asisten: { name: "Andi Pratama", email: "asisten.mrbe@demo.local" } },
    { code: "PSKE", region: riau1.id, asisten: { name: "Yusuf Hidayat", email: "asisten.pske@demo.local" } },
  ];
  const estates: Record<string, { id: string; regionId: string; asistenId: string }> = {};
  for (const e of estateDefs) {
    const asistenId = await createUser({ ...e.asisten, role: "ASISTEN_KEBUN" });
    const est = await prisma.estate.create({ data: { code: e.code, name: `Estate ${e.code}`, regionId: e.region, asistenId } });
    estates[e.code] = { id: est.id, regionId: e.region, asistenId };
  }

  // Perangkat: 100 operasional + 10 backup
  const pemanen = ["Andi Saputra", "Joko Susilo", "Wahyu Nugroho", "Slamet Riyadi", "Bambang", "Hendra", "Sari", "Dewi", "Rahmat", "Teguh"];
  const perEstate: Record<string, number> = { SBNE: 26, SBKE: 24, KILE: 22, MRBE: 16, PSKE: 12 };
  const devices: Record<string, string> = {}; // imei -> id
  let serial = 100;
  for (const [code, count] of Object.entries(perEstate)) {
    for (let i = 1; i <= count; i++) {
      serial++;
      const imei = `861234567890${String(serial).padStart(3, "0")}`;
      const year = serial % 3 === 0 ? 2025 : 2026;
      // Tanggal install 2026 dibatasi Jan–Agu agar tidak melewati tanggal kasus contoh.
      const month = year === 2025 ? ((serial * 7) % 12) + 1 : ((serial * 7) % 8) + 1;
      const install = d(`${year}-${String(month).padStart(2, "0")}-${String((serial % 27) + 1).padStart(2, "0")}`);
      const status = serial % 37 === 0 ? "HILANG" : "AKTIF";
      const dev = await prisma.device.create({
        data: {
          imei,
          assetNo: `GPS-${code}-${String(i).padStart(3, "0")}`,
          ownerEstateId: estates[code].id,
          userEstateId: estates[code].id,
          pemanen: pemanen[serial % pemanen.length],
          vendorId: caveo.id,
          installDate: install,
          warrantyStart: install,
          status,
          events: { create: { occurredAt: install, description: `Instalasi ${code} · perangkat aktif.` } },
        },
      });
      devices[imei] = dev.id;
    }
  }
  for (let i = 1; i <= 10; i++) {
    const imei = `8612345678900${String(i).padStart(2, "0")}`;
    await prisma.device.create({
      data: {
        imei,
        kind: "BACKUP",
        status: "BACKUP",
        backupCode: `BCK-ROS-${String(i).padStart(3, "0")}`,
        backupRegionId: i <= 7 ? jambi2.id : jambi1.id,
        vendorId: caveo.id,
        warrantyStart: d("2026-01-05"),
        installDate: d("2026-01-05"),
      },
    });
  }

  // Kasus contoh di berbagai tahap (dijalankan lewat state machine agar konsisten)
  let seq = 0;
  async function seedCase(estateCode: string, imeiSerial: number, damageType: string, reported: string, actions: Action[], opts: { backup?: string; outcome?: "KEMBALI" | "BEREDAR" | "BARU"; fromStock?: string; voidCost?: number } = {}) {
    seq++;
    const est = estates[estateCode];
    const imei = `861234567890${String(imeiSerial).padStart(3, "0")}`;
    const deviceId = devices[imei];
    const dev = await prisma.device.findUniqueOrThrow({ where: { id: deviceId } });
    const actor: Record<string, string> = { ASISTEN_KEBUN: est.asistenId, ROSIT: est.regionId === riau1.id ? regmis : rosit, OPTR: optr, VENDOR: vendor };
    const ownerRole: Record<Stage, string | null> = {
      PENGECEKAN_AWAL: "ASISTEN_KEBUN", VERIFIKASI_ROSIT: "ROSIT", PEMERIKSAAN_OPTR: "OPTR", PERBAIKAN_VENDOR: "VENDOR",
      QC_OPTR: "OPTR", ROSIT_PASCA_QC: "ROSIT", PENERIMAAN: "ASISTEN_KEBUN", SELESAI: null, SELESAI_DI_ESTATE: null,
    };

    let stage: Stage = "PENGECEKAN_AWAL";
    let replacementId: string | null = null;
    const outcome = opts.outcome ?? "BARU";
    const stockUnit = opts.fromStock ? await prisma.device.findUniqueOrThrow({ where: { backupCode: opts.fromStock } }) : null;
    const replImei = stockUnit?.imei ?? `8612345678990${String(seq).padStart(2, "0")}`;
    const ws = opts.voidCost ? "VOID" : "COVER";
    let t = d(reported);
    const c = await prisma.case.create({
      data: {
        number: `GPS-2026-${String(seq).padStart(3, "0")}`, year: 2026, seq,
        deviceId, estateId: est.id, regionId: est.regionId, reporterId: est.asistenId,
        pemanen: dev.pemanen, reportedAt: t, createdAt: t, isDraft: actions.length === 0,
      },
    });
    await prisma.activityLog.create({ data: { caseId: c.id, actorId: est.asistenId, role: "ASISTEN_KEBUN", stage, createdAt: t, description: `Draf ${c.number} dibuat untuk IMEI ${imei}.` } });

    for (const action of actions) {
      const role = ownerRole[stage]!;
      const tr: { to: Stage; label: string } = TRANSITIONS[stage]![action]!;
      const data: Record<string, unknown> =
        stage === "PENGECEKAN_AWAL" ? { pemanen: dev.pemanen, damageType, chronology: `Perangkat dilaporkan: ${damageType.toLowerCase()}. Restart, pemeriksaan baterai, sinyal, SIM dan lampu sudah dilakukan.` }
        : stage === "PERBAIKAN_VENDOR" ? { hasil: "DAPAT", rca: "Device Error: gangguan jalur daya dan penurunan kapasitas baterai.", sparepart: "1 port pengisian; 1 baterai", damageCategory: "DEVICE_ERROR", warrantyStatus: ws, outcome, ...(outcome === "KEMBALI" ? {} : { replacementImei: replImei }), ...(opts.voidCost ? { repairCost: String(opts.voidCost) } : {}) }
        : stage === "PENERIMAAN" ? { receivedBy: "Asisten Kebun", receivedAt: t.toISOString() }
        : {};
      await prisma.caseStep.create({
        data: { caseId: c.id, stage, actorId: actor[role], action, submittedAt: t, checklist: defaultChecklist(stage), data: data as Prisma.InputJsonValue, notes: stage === "PENGECEKAN_AWAL" ? null : `Pemeriksaan ${STAGE_LABEL[stage]} selesai.` },
      });
      await prisma.activityLog.create({ data: { caseId: c.id, actorId: actor[role], role, stage, createdAt: t, description: `${STAGE_LABEL[stage]}: ${tr.label}.` } });
      if (action === "SEND_TO_ROSIT") {
        await prisma.case.update({ where: { id: c.id }, data: { damageType, chronology: String(data.chronology), isDraft: false } });
        await prisma.device.update({ where: { id: deviceId }, data: { status: "REPAIR" } });
        await prisma.deviceEvent.create({ data: { deviceId, caseId: c.id, occurredAt: t, description: `Laporan ${c.number} dibuat · Aktif → Repair.` } });
      }
      if (stage === "PERBAIKAN_VENDOR" && !replacementId) {
        // Hasil perbaikan sesuai foto flow warranty: KEMBALI / BEREDAR (stok region) / BARU.
        const costEstateId = !opts.voidCost ? null : outcome === "KEMBALI" ? dev.ownerEstateId : outcome === "BEREDAR" ? dev.userEstateId : est.id;
        await prisma.case.update({ where: { id: c.id }, data: { damageCategory: "DEVICE_ERROR", warrantyStatus: ws, outcome, repairCost: opts.voidCost ?? null, costEstateId } });
        if (outcome === "KEMBALI") {
          await prisma.deviceEvent.create({ data: { deviceId, caseId: c.id, occurredAt: t, description: `Vendor: diperbaiki, unit yang sama kembali ke estate.` } });
        } else {
          await prisma.device.update({ where: { id: deviceId }, data: { assetNo: null, status: "DIGANTI_MENUNGGU" } });
          const repl = stockUnit
            ? await prisma.device.update({
                where: { id: stockUnit.id },
                data: { kind: "OPERASIONAL", status: "REPAIR", backupCode: null, backupRegionId: null, assetNo: dev.assetNo, ownerEstateId: est.id, userEstateId: est.id, pemanen: dev.pemanen, replacesId: deviceId },
              })
            : await prisma.device.create({
                data: { imei: replImei, assetNo: dev.assetNo, status: "REPAIR", ownerEstateId: est.id, userEstateId: est.id, pemanen: dev.pemanen, vendorId: dev.vendorId, warrantyStart: t, replacesId: deviceId },
              });
          replacementId = repl.id;
          await prisma.case.update({ where: { id: c.id }, data: { replacementDeviceId: repl.id } });
          await prisma.deviceEvent.create({ data: { deviceId, caseId: c.id, occurredAt: t, description: `Diganti vendor dengan IMEI ${replImei} (${outcome === "BEREDAR" ? "GPS Beredar" : "unit baru"}). No. aset ${dev.assetNo} dipindah. Status menunggu keputusan OPTR.` } });
          await prisma.deviceEvent.create({ data: { deviceId: repl.id, caseId: c.id, occurredAt: t, description: stockUnit ? `Keluar dari stok region (${opts.fromStock}) sebagai pengganti ${imei} (${c.number}).` : `Unit baru pengganti ${imei} (${c.number}).` } });
        }
      }
      if (action === "CLOSE" || action === "RESOLVE_AT_ESTATE") {
        await prisma.case.update({ where: { id: c.id }, data: { closedAt: t, isDraft: false } });
        await prisma.device.update({ where: { id: replacementId ?? deviceId }, data: { status: "AKTIF", ...(replacementId ? { installDate: t } : {}) } });
        await prisma.backupLoan.updateMany({ where: { caseId: c.id, returnedAt: null }, data: { returnedAt: t } });
      }
      if (action === "SEND_TO_VENDOR" && opts.backup) {
        // ROSIT meminjamkan backup saat unit dibawa ke OPTR / vendor.
        const b = await prisma.device.findUniqueOrThrow({ where: { backupCode: opts.backup } });
        await prisma.backupLoan.create({ data: { deviceId: b.id, estateId: est.id, caseId: c.id, sentAt: t, reference: `${opts.backup} · ${c.number}` } });
        await prisma.deviceEvent.create({ data: { deviceId: b.id, caseId: c.id, occurredAt: t, description: `Dipinjamkan ke ${estateCode} untuk ${c.number}.` } });
      }
      stage = tr.to;
      t = new Date(t.getTime() + 1000 * 60 * 60 * 30);
    }
    await prisma.case.update({ where: { id: c.id }, data: { stage, updatedAt: t } });
  }

  const toVendor: Action[] = ["SEND_TO_ROSIT", "SEND_TO_OPTR", "SEND_TO_VENDOR"];
  await seedCase("SBNE", 101, "GPS tidak mengirim lokasi", "2026-10-01", toVendor, { backup: "BCK-ROS-001" });
  await seedCase("SBKE", 127, "Baterai cepat habis", "2026-10-02", toVendor, { backup: "BCK-ROS-002" });
  await seedCase("KILE", 151, "Tidak menyala", "2026-10-03", ["SEND_TO_ROSIT", "SEND_TO_OPTR"]);
  await seedCase("SBNE", 102, "Sinyal terputus", "2026-10-05", ["SEND_TO_ROSIT"]);
  await seedCase("KILE", 152, "Port pengisian rusak", "2026-10-06", [...toVendor, "SEND_TO_OPTR", "QC_PASS", "POSTQC_PASS"], { backup: "BCK-ROS-003", outcome: "KEMBALI" });
  await seedCase("SBKE", 128, "Lampu mati", "2026-10-08", [...toVendor, "SEND_TO_OPTR"], { outcome: "BEREDAR", fromStock: "BCK-ROS-005", voidCost: 850000 });
  await seedCase("SBNE", 103, "Baterai cepat habis", "2026-09-10", [...toVendor, "SEND_TO_OPTR", "QC_PASS", "POSTQC_PASS", "CLOSE"], { backup: "BCK-ROS-004", outcome: "BARU" });
  await seedCase("MRBE", 173, "GPS tidak mengirim lokasi", "2026-09-20", ["RESOLVE_AT_ESTATE"]);
  await seedCase("PSKE", 189, "Sinyal terputus", "2026-10-07", ["SEND_TO_ROSIT"]);
  await seedCase("SBNE", 104, "Tidak menyala", "2026-10-09", []); // draf

  console.log(`Seed selesai. Password semua akun demo: ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
