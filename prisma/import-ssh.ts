/**
 * Import data GPS asli (ekspor "db_gps_ssh.csv") — MENGGANTIKAN seluruh data di database.
 *
 *   npm run db:import -- ../db_gps_ssh.csv            (tulis ke database)
 *   npm run db:import -- ../db_gps_ssh.csv --dry-run  (hanya ringkasan, tidak menulis)
 *
 * Keputusan (docs/keputusan.md, Q47–Q52):
 *  - Nama pemanen DISAMARKAN ("Pemanen SMSE-0012"); nama asli tidak pernah disimpan.
 *  - Akun placeholder: 1 Asisten per estate, 1 ROSIT per region, 1 OPTR, 1 Vendor (password = SEED_PASSWORD).
 *  - Setiap baris kerusakan → 1 kasus (isImported = true): selesai → SELESAI, belum selesai → tahap yang sesuai.
 *  - Tanggal install/beli tidak ada → garansi kosong (OPTR dapat mengisi lewat Edit perangkat).
 *  - File CSV berisi data perusahaan: JANGAN di-commit ke git.
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient, type CaseStage, type DeviceStatus, type Prisma } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const csvPath = args.find((a) => !a.startsWith("--")) ?? "../db_gps_ssh.csv";
const PASSWORD = process.env.SEED_PASSWORD ?? "demo12345";
const prisma = new PrismaClient();

// ───────────── CSV ─────────────
type Row = Record<string, string>;
function parseCsv(text: string): Row[] {
  const lines: string[][] = [];
  let field = "", row: string[] = [], q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') q = false;
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ";") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field.replace(/\r$/, "")); lines.push(row); row = []; field = ""; }
    else field += ch;
  }
  if (field || row.length) { row.push(field); lines.push(row); }
  const header = lines[0].map((h) => h.trim());
  return lines.slice(1).filter((l) => l.some((v) => v.trim())).map((l) => Object.fromEntries(header.map((h, i) => [h, (l[i] ?? "").replace(/ /g, " ").trim()])));
}

const clean = (v: string | undefined) => (!v || v === "#REF!" || v === "-" ? "" : v.trim());
function date(v: string | undefined): Date | null {
  const m = clean(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T08:00:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}
function normRegion(r: string): string {
  const s = r.toUpperCase().replace(/\s+/g, " ").trim();
  return s.replace(/^([A-Z]+)(\d+)$/, "$1 $2"); // SUMSEL2 → SUMSEL 2
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

// ───────────── Pemetaan ─────────────
function deviceStatus(r: Row): DeviceStatus {
  const k = clean(r["Kondisi GPS Akhir"]) || clean(r["Kondisi GPS Awal"]);
  if (k === "Permanen Rusak") return "AFKIR";
  if (k === "Hilang") return "HILANG";
  if (k === "Rusak") return "REPAIR";
  return "AKTIF";
}

const STAGE_DATES: { col: string; stage: CaseStage; role: "ASISTEN_KEBUN" | "ROSIT" | "OPTR" | "VENDOR"; text: string }[] = [
  { col: "Tanggal Kerusakan", stage: "PENGECEKAN_AWAL", role: "ASISTEN_KEBUN", text: "Kerusakan dilaporkan di estate" },
  { col: "Tanggal Pengiriman ke OPTR dari Kebun", stage: "VERIFIKASI_ROSIT", role: "ROSIT", text: "Unit dikirim dari kebun ke OPTR" },
  { col: "Tanggal Diterima OPTR", stage: "PEMERIKSAAN_OPTR", role: "OPTR", text: "Unit diterima OPTR" },
  { col: "Tanggal Pick Up by Vendor", stage: "PERBAIKAN_VENDOR", role: "VENDOR", text: "Unit diambil vendor" },
  { col: "Tanggal Pengiriman ke OPTR dari Vendor", stage: "QC_OPTR", role: "VENDOR", text: "Unit dikirim vendor ke OPTR" },
  { col: "Tanggal Pengiriman ke Kebun/Rosit", stage: "ROSIT_PASCA_QC", role: "OPTR", text: "Unit dikirim ke kebun / ROSIT" },
  { col: "Tanggal Diterima Estate", stage: "PENERIMAAN", role: "ASISTEN_KEBUN", text: "Unit diterima estate" },
];

/** Tahap kasus dari kolom Posisi Saat Ini + Tindakan Perbaikan + tanggal. */
function caseStage(r: Row, historical: boolean): CaseStage {
  if (historical) return "SELESAI";
  const pos = clean(r["Posisi Saat Ini"]);
  const act = clean(r["Tindakan Perbaikan"]).toLowerCase();
  const has = (c: string) => !!date(r[c]);
  if (act.startsWith("tidak dapat") || act.startsWith("penggantian")) return "SELESAI";
  if (act.startsWith("sudah diperbaiki")) {
    if (pos === "OPTR") return "QC_OPTR";
    if (pos === "Vendor") return "PERBAIKAN_VENDOR";
    if (pos === "ROSIT") return "ROSIT_PASCA_QC";
    if (pos !== "Estate" && has("Tanggal Pengiriman ke Kebun/Rosit") && !has("Tanggal Diterima Estate")) return "PENERIMAAN";
    return "SELESAI";
  }
  if (act.startsWith("sedang")) return "PERBAIKAN_VENDOR";
  // Belum diterima vendor / lainnya
  if (pos === "Vendor" || has("Tanggal Pick Up by Vendor")) return "PERBAIKAN_VENDOR";
  if (pos === "OPTR" || has("Tanggal Diterima OPTR") || has("Tanggal Pengiriman ke OPTR dari Kebun")) return "PEMERIKSAAN_OPTR";
  return "VERIFIKASI_ROSIT";
}

const CATEGORY: Record<string, string> = { "Product Defect": "DEVICE_ERROR", "User Factor": "HUMAN_ERROR" };

async function main() {
  const text = new TextDecoder("windows-1252").decode(readFileSync(csvPath));
  const rows = parseCsv(text);
  if (!rows.length || !("IMEI" in rows[0])) throw new Error("Format CSV tidak dikenali (kolom IMEI tidak ada).");

  // Master data
  const regions = new Map<string, string>(); // code → psm
  const estates = new Map<string, string>(); // estate → region
  for (const r of rows) {
    const rg = normRegion(r["Region"]);
    regions.set(rg, clean(r["PSM"]) || regions.get(rg) || "");
    estates.set(clean(r["Estate"]).toUpperCase(), rg);
  }

  // Nama pemanen disamarkan per estate
  const pseudo = new Map<string, string>();
  const counter = new Map<string, number>();
  const pemanenOf = (r: Row) => {
    const est = clean(r["Estate"]).toUpperCase();
    const name = clean(r["Nama User"]).toUpperCase();
    if (!name) return null;
    const key = `${est}|${name}`;
    if (!pseudo.has(key)) {
      const n = (counter.get(est) ?? 0) + 1;
      counter.set(est, n);
      pseudo.set(key, `Pemanen ${est}-${String(n).padStart(4, "0")}`);
    }
    return pseudo.get(key)!;
  };

  // Perangkat: baris "Current" terakhir per IMEI
  const byImei = new Map<string, Row[]>();
  for (const r of rows) {
    const imei = clean(r["IMEI"]);
    if (!/^\d{15}$/.test(imei)) continue;
    byImei.set(imei, [...(byImei.get(imei) ?? []), r]);
  }
  const current = (list: Row[]) =>
    [...list].sort((a, b) => (a["Historical or Current"] === "Current" ? 1 : 0) - (b["Historical or Current"] === "Current" ? 1 : 0) || Number(a["Case"] || 0) - Number(b["Case"] || 0)).at(-1)!;

  // Kasus: baris dengan informasi kerusakan
  type CasePlan = { imei: string; r: Row; stage: CaseStage; reportedAt: Date; dates: { d: Date; s: (typeof STAGE_DATES)[number] }[] };
  const plans: CasePlan[] = [];
  const importDate = new Date();
  for (const [imei, list] of byImei) {
    const dmg = list.filter((r) => clean(r["Jenis Kerusakan"]) || clean(r["Tindakan Perbaikan"]));
    dmg.sort((a, b) => Number(a["Case"] || 0) - Number(b["Case"] || 0));
    dmg.forEach((r, idx) => {
      const historical = r["Historical or Current"] === "Historical" || idx < dmg.length - 1;
      const dates = STAGE_DATES.map((s) => ({ d: date(r[s.col]), s })).filter((x): x is { d: Date; s: (typeof STAGE_DATES)[number] } => !!x.d);
      const reportedAt = dates.length ? new Date(Math.min(...dates.map((x) => x.d.getTime()))) : importDate;
      plans.push({ imei, r, stage: caseStage(r, historical), reportedAt, dates });
    });
  }
  plans.sort((a, b) => a.reportedAt.getTime() - b.reportedAt.getTime());
  // Perangkat dengan kasus yang masih berjalan sedang berada di luar estate → Repair.
  const activeImei = new Set(plans.filter((p) => p.stage !== "SELESAI").map((p) => p.imei));
  const statusOf = (imei: string, r: Row): DeviceStatus => (activeImei.has(imei) ? "REPAIR" : deviceStatus(r));
  for (const r of rows) pemanenOf(r);

  // ───── Ringkasan ─────
  const count = <T,>(xs: T[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>())].sort((a, b) => b[1] - a[1]);
  console.log(`Baris CSV: ${rows.length} | Region: ${regions.size} | Estate: ${estates.size} | Perangkat: ${byImei.size}`);
  console.log("Region→PSM:", [...regions].map(([k, v]) => `${k}(${v})`).join(", "));
  console.log("Status perangkat:", count([...byImei].map(([imei, l]) => statusOf(imei, current(l)))));
  console.log("Kepemilikan:", count([...byImei.values()].map((l) => clean(current(l)["Kepemilikan"]))));
  console.log(`Kasus: ${plans.length} → per tahap:`, count(plans.map((p) => p.stage)));
  console.log("Kasus tanpa tanggal sama sekali (pakai tanggal impor):", plans.filter((p) => !p.dates.length).length);
  console.log("Pemanen tersamar:", pseudo.size);
  if (DRY) return;

  // ───── Tulis ke database ─────
  console.log("Menghapus data lama…");
  await prisma.$transaction([
    prisma.notification.deleteMany(), prisma.attachment.deleteMany(), prisma.activityLog.deleteMany(), prisma.caseStep.deleteMany(),
    prisma.backupLoan.deleteMany(), prisma.deviceEvent.deleteMany(), prisma.case.deleteMany(),
  ]);
  await prisma.device.updateMany({ data: { replacesId: null } });
  await prisma.$transaction([
    prisma.device.deleteMany(), prisma.estate.deleteMany(), prisma.region.deleteMany(), prisma.session.deleteMany(),
    prisma.account.deleteMany(), prisma.user.deleteMany(), prisma.vendor.deleteMany(),
  ]);

  const vendor = await prisma.vendor.create({ data: { name: "CAVEO" } });
  const hash = await hashPassword(PASSWORD);
  const users: Prisma.UserCreateManyInput[] = [];
  const accounts: Prisma.AccountCreateManyInput[] = [];
  const mkUser = (name: string, email: string, role: string, extra: Partial<Prisma.UserCreateManyInput> = {}) => {
    const id = randomUUID();
    users.push({ id, name, email, emailVerified: true, role, ...extra });
    accounts.push({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
    return id;
  };
  const optr = mkUser("OPTR Jakarta", "optr@demo.local", "OPTR");
  const vend = mkUser("Tim CAVEO", "vendor@demo.local", "VENDOR", { vendorId: vendor.id });
  const rositOf = new Map<string, string>();
  for (const rg of [...regions.keys()].sort()) rositOf.set(rg, mkUser(`ROSIT ${rg}`, `rosit.${slug(rg)}@demo.local`, "ROSIT", { jabatan: "ROSIT" }));
  const asistenOf = new Map<string, string>();
  for (const es of [...estates.keys()].sort()) asistenOf.set(es, mkUser(`Asisten ${es}`, `asisten.${slug(es)}@demo.local`, "ASISTEN_KEBUN"));
  await prisma.user.createMany({ data: users });
  await prisma.account.createMany({ data: accounts });
  console.log(`Akun dibuat: ${users.length}`);

  const regionId = new Map<string, string>();
  for (const [code, psm] of regions) {
    const r = await prisma.region.create({ data: { code, name: code, psm: psm || null, rositId: rositOf.get(code) } });
    regionId.set(code, r.id);
  }
  const estateId = new Map<string, string>();
  await prisma.estate.createMany({
    data: [...estates].map(([code, rg]) => ({ id: randomUUID(), code, name: `Estate ${code}`, regionId: regionId.get(rg)!, asistenId: asistenOf.get(code) })),
  });
  for (const e of await prisma.estate.findMany()) estateId.set(e.code, e.id);

  // Perangkat
  const deviceId = new Map<string, string>();
  const devData: Prisma.DeviceCreateManyInput[] = [];
  for (const [imei, list] of byImei) {
    const r = current(list);
    const est = estateId.get(clean(r["Estate"]).toUpperCase())!;
    const id = randomUUID();
    deviceId.set(imei, id);
    devData.push({
      id, imei, kind: "OPERASIONAL", status: statusOf(imei, r), ownerEstateId: est, userEstateId: est,
      pemanen: pemanenOf(r), division: clean(r["Division"]).toUpperCase() || null, ownership: clean(r["Kepemilikan"]) || null, vendorId: vendor.id,
    });
  }
  for (let i = 0; i < devData.length; i += 1000) await prisma.device.createMany({ data: devData.slice(i, i + 1000) });
  console.log(`Perangkat dibuat: ${devData.length}`);

  // Kasus + log + riwayat
  const seqByYear = new Map<number, number>();
  const cases: Prisma.CaseCreateManyInput[] = [];
  const logs: Prisma.ActivityLogCreateManyInput[] = [];
  const events: Prisma.DeviceEventCreateManyInput[] = [];
  const actorFor = (role: string, es: string, rg: string) => (role === "OPTR" ? optr : role === "VENDOR" ? vend : role === "ROSIT" ? rositOf.get(rg)! : asistenOf.get(es)!);
  for (const p of plans) {
    const r = p.r;
    const es = clean(r["Estate"]).toUpperCase();
    const rg = normRegion(r["Region"]);
    const year = p.reportedAt.getFullYear();
    const seq = (seqByYear.get(year) ?? 0) + 1;
    seqByYear.set(year, seq);
    const id = randomUUID();
    const number = `GPS-${year}-${String(seq).padStart(3, "0")}`;
    const final = p.stage === "SELESAI";
    const last = p.dates.length ? new Date(Math.max(...p.dates.map((x) => x.d.getTime()))) : p.reportedAt;
    const remarks = clean(r["Remarks"]);
    const cause = clean(r["Cause (Rusak Permanen)"]);
    const tindakan = clean(r["Tindakan Perbaikan"]);
    const chronology = [
      "Diimpor dari data GPS SSH.",
      tindakan && `Tindakan: ${tindakan}.`,
      remarks && `Keterangan: ${remarks}.`,
      cause && `Penyebab rusak permanen: ${cause}.`,
      clean(r["Posisi Saat Ini"]) && `Posisi saat diimpor: ${clean(r["Posisi Saat Ini"])}.`,
      clean(r["Lama Perbaikan"]) && `Lama perbaikan: ${clean(r["Lama Perbaikan"])} hari.`,
    ].filter(Boolean).join(" ");
    cases.push({
      id, number, year, seq, stage: p.stage, deviceId: deviceId.get(p.imei)!, estateId: estateId.get(es)!, regionId: regionId.get(rg)!,
      reporterId: asistenOf.get(es)!, pemanen: pemanenOf(r), damageType: clean(r["Part Kerusakan"]) || clean(r["Jenis Kerusakan"]) || "Tidak diketahui",
      chronology, reportedAt: p.reportedAt, createdAt: p.reportedAt, updatedAt: final ? last : p.reportedAt, isDraft: false, isImported: true,
      damageCategory: CATEGORY[clean(r["Jenis Kerusakan"])] ?? null,
      outcome: tindakan.toLowerCase().startsWith("penggantian") ? "BARU" : tindakan.toLowerCase().startsWith("sudah") ? "KEMBALI" : null,
      closedAt: final ? last : null,
    });
    for (const { d, s } of p.dates) {
      logs.push({ id: randomUUID(), caseId: id, actorId: actorFor(s.role, es, rg), role: s.role, stage: s.stage, createdAt: d, description: `${s.text} (data impor).` });
      events.push({ id: randomUUID(), deviceId: deviceId.get(p.imei)!, caseId: id, occurredAt: d, description: `${number}: ${s.text}.` });
    }
    const summary = [clean(r["Jenis Kerusakan"]), clean(r["Part Kerusakan"]), tindakan, remarks, cause && `Penyebab: ${cause}`].filter(Boolean).join(" · ");
    events.push({ id: randomUUID(), deviceId: deviceId.get(p.imei)!, caseId: id, occurredAt: last, description: `${number}: ${summary || "Kasus diimpor"}.` });
    logs.push({ id: randomUUID(), caseId: id, actorId: optr, role: "OPTR", stage: p.stage, createdAt: last, description: `Kasus diimpor dari data GPS SSH. ${final ? "Status akhir: selesai." : "Status saat ini dilanjutkan di aplikasi."}` });
  }
  for (let i = 0; i < cases.length; i += 500) await prisma.case.createMany({ data: cases.slice(i, i + 500) });
  for (let i = 0; i < logs.length; i += 1000) await prisma.activityLog.createMany({ data: logs.slice(i, i + 1000) });

  // Riwayat untuk perangkat hilang (tanpa kasus)
  for (const [imei, list] of byImei) {
    if (deviceStatus(current(list)) === "HILANG" && !plans.some((p) => p.imei === imei)) {
      events.push({ id: randomUUID(), deviceId: deviceId.get(imei)!, occurredAt: importDate, description: "Tercatat hilang (data GPS SSH)." });
    }
  }
  for (let i = 0; i < events.length; i += 1000) await prisma.deviceEvent.createMany({ data: events.slice(i, i + 1000) });
  console.log(`Kasus: ${cases.length} · Log: ${logs.length} · Riwayat: ${events.length}`);
  console.log(`Selesai. Password semua akun: ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
