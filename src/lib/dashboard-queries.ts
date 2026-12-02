import "server-only";
import type { DeviceStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { caseScope, deviceScope, type CurrentUser } from "./session";
import { HAPPY_PATH, STAGE_LABEL, STAGE_OWNER, type Stage } from "./workflow";
import { ROLE_LABEL } from "./roles";

/** Filter global dashboard (tersimpan di URL agar bisa dibagikan). */
export type DashFilters = { psm?: string; region?: string; estate?: string; division?: string; periode: Periode };
export const PERIODES = [
  { value: "all", label: "Semua waktu" },
  { value: "30d", label: "30 hari terakhir" },
  { value: "90d", label: "3 bulan terakhir" },
  { value: "180d", label: "6 bulan terakhir" },
  { value: "365d", label: "12 bulan terakhir" },
  { value: "2026", label: "Tahun 2026" },
  { value: "2025", label: "Tahun 2025" },
] as const;
export type Periode = (typeof PERIODES)[number]["value"];

export function parseDashFilters(sp: Record<string, string | string[] | undefined>): DashFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "") || undefined;
  const p = one("periode");
  return {
    psm: one("psm"),
    region: one("region"),
    estate: one("estate"),
    division: one("divisi"),
    periode: (PERIODES.some((x) => x.value === p) ? p : "all") as Periode,
  };
}

function periodRange(p: Periode, now = new Date()): { from?: Date; to?: Date } {
  const days = { "30d": 30, "90d": 90, "180d": 180, "365d": 365 } as const;
  if (p in days) return { from: new Date(now.getTime() - days[p as keyof typeof days] * 86_400_000) };
  if (p === "2026" || p === "2025") return { from: new Date(`${p}-01-01T00:00:00+07:00`), to: new Date(`${Number(p) + 1}-01-01T00:00:00+07:00`) };
  return {};
}

function areaCase(f: DashFilters): Prisma.CaseWhereInput[] {
  const and: Prisma.CaseWhereInput[] = [];
  if (f.psm) and.push({ region: { psm: f.psm } });
  if (f.region) and.push({ region: { code: f.region } });
  if (f.estate) and.push({ estate: { code: f.estate } });
  if (f.division) and.push({ OR: [{ device: { division: f.division } }, { replacementDevice: { division: f.division } }] });
  return and;
}
function areaDevice(f: DashFilters): Prisma.DeviceWhereInput[] {
  const and: Prisma.DeviceWhereInput[] = [];
  if (f.psm) and.push({ OR: [{ userEstate: { region: { psm: f.psm } } }, { backupRegion: { psm: f.psm } }] });
  if (f.region) and.push({ OR: [{ userEstate: { region: { code: f.region } } }, { backupRegion: { code: f.region } }] });
  if (f.estate) and.push({ userEstate: { code: f.estate } });
  if (f.division) and.push({ division: f.division });
  return and;
}

const FINAL: Stage[] = ["SELESAI", "SELESAI_DI_ESTATE"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;

export async function getDashboard(user: CurrentUser, f: DashFilters) {
  const { from, to } = periodRange(f.periode);
  const caseArea: Prisma.CaseWhereInput = { AND: [caseScope(user), ...areaCase(f)] };
  const periodWhere: Prisma.CaseWhereInput = from || to ? { reportedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {};

  const [cases, devices, regions] = await Promise.all([
    prisma.case.findMany({
      where: { AND: [caseArea, periodWhere, { isDraft: false }] },
      select: {
        id: true, stage: true, damageType: true, damageCategory: true, reportedAt: true, closedAt: true, chronology: true, repairCost: true,
        estate: { select: { code: true } }, region: { select: { code: true, psm: true } },
      },
    }),
    prisma.device.findMany({
      where: { AND: [deviceScope(user), ...areaDevice(f)] },
      select: { status: true, kind: true, userEstate: { select: { code: true, region: { select: { code: true, psm: true } } } }, backupRegion: { select: { code: true, psm: true } } },
    }),
    prisma.region.findMany({ select: { code: true, psm: true }, orderBy: { code: "asc" } }),
  ]);
  // Tren & perbandingan bulan lalu memakai seluruh periode (tidak terpotong filter periode).
  const trendCases = f.periode === "all" ? cases : await prisma.case.findMany({
    where: { AND: [caseArea, { isDraft: false }] },
    select: { reportedAt: true, closedAt: true, stage: true },
  });

  // ── KPI perangkat
  const devTotal = devices.length;
  const byStatus = (s: DeviceStatus) => devices.filter((d) => d.status === s).length;
  const statusCounts = { AKTIF: byStatus("AKTIF"), REPAIR: byStatus("REPAIR"), BACKUP: byStatus("BACKUP"), AFKIR: byStatus("AFKIR"), HILANG: byStatus("HILANG"), DIGANTI_MENUNGGU: byStatus("DIGANTI_MENUNGGU") };

  // ── KPI kasus
  const total = cases.length;
  const active = cases.filter((c) => !FINAL.includes(c.stage as Stage));
  const done = total - active.length;
  const durations = cases.filter((c) => c.closedAt && FINAL.includes(c.stage as Stage)).map((c) => (c.closedAt!.getTime() - c.reportedAt.getTime()) / 86_400_000).filter((d) => d >= 0);
  const avgDays = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;
  const atVendor = active.filter((c) => c.stage === "PERBAIKAN_VENDOR").length;

  // ── Perbandingan bulan ini vs bulan lalu
  const now = new Date();
  const thisM = monthKey(now);
  const lastM = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const cnt = (key: string, pick: "reportedAt" | "closedAt") => trendCases.filter((c) => c[pick] && monthKey(c[pick]!) === key).length;
  const compare = { reportedThis: cnt(thisM, "reportedAt"), reportedLast: cnt(lastM, "reportedAt"), closedThis: cnt(thisM, "closedAt"), closedLast: cnt(lastM, "closedAt") };

  // ── Tren 12 bulan
  const trend = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const k = monthKey(d);
    return { key: k, label: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, dilaporkan: cnt(k, "reportedAt"), selesai: cnt(k, "closedAt") };
  });

  // ── Kasus aktif per tahap
  const SHORT: Partial<Record<Stage, string>> = {
    PENGECEKAN_AWAL: "Cek awal", VERIFIKASI_ROSIT: "Verif. ROSIT", PEMERIKSAAN_OPTR: "Periksa OPTR", PERBAIKAN_VENDOR: "Vendor",
    QC_OPTR: "QC OPTR", ROSIT_PASCA_QC: "ROSIT pasca-QC", PENERIMAAN: "Penerimaan",
  };
  const byStage = HAPPY_PATH.map((s) => ({
    stage: s, label: `${STAGE_LABEL[s]} (${STAGE_OWNER[s] ? ROLE_LABEL[STAGE_OWNER[s]!] : ""})`, owner: SHORT[s] ?? STAGE_LABEL[s], value: active.filter((c) => c.stage === s).length,
  }));

  // ── Kerusakan per part / kategori / penyebab
  const tally = (xs: (string | null | undefined)[]) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(x || "Tidak diketahui", (m.get(x || "Tidak diketahui") ?? 0) + 1);
    return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };
  const byPart = tally(cases.map((c) => c.damageType)).slice(0, 10);
  const CAT = { DEVICE_ERROR: "Product Defect / Device Error", HUMAN_ERROR: "User Factor / Human Error", LAINNYA: "Lainnya" } as Record<string, string>;
  const byCategory = tally(cases.map((c) => (c.damageCategory ? CAT[c.damageCategory] ?? c.damageCategory : "Belum diperiksa"))).map((x) => ({
    ...x,
    key: Object.entries(CAT).find(([, v]) => v === x.label)?.[0] ?? "BELUM",
  }));
  const causes = tally(cases.map((c) => c.chronology?.match(/Penyebab rusak permanen: ([^.]+)\./)?.[1]?.trim() ?? null).filter((x) => x)).slice(0, 6);

  // ── Top estate (kasus aktif)
  const estMap = new Map<string, { estate: string; region: string; active: number; total: number }>();
  for (const c of cases) {
    const e = estMap.get(c.estate.code) ?? { estate: c.estate.code, region: c.region.code, active: 0, total: 0 };
    e.total++;
    if (!FINAL.includes(c.stage as Stage)) e.active++;
    estMap.set(c.estate.code, e);
  }
  const topEstates = [...estMap.values()].sort((a, b) => b.active - a.active || b.total - a.total).slice(0, 10);

  // ── Ringkasan per region (heatmap)
  const regionRows = regions
    .map((r) => {
      const devs = devices.filter((d) => (d.userEstate?.region.code ?? d.backupRegion?.code) === r.code);
      const cs = cases.filter((c) => c.region.code === r.code);
      const act = cs.filter((c) => !FINAL.includes(c.stage as Stage)).length;
      return {
        region: r.code, psm: r.psm,
        devices: devs.length,
        aktif: devs.filter((d) => d.status === "AKTIF").length,
        repair: devs.filter((d) => d.status === "REPAIR").length,
        afkir: devs.filter((d) => d.status === "AFKIR").length,
        hilang: devs.filter((d) => d.status === "HILANG").length,
        kasus: cs.length, aktifKasus: act,
        rate: devs.length ? (cs.length / devs.length) * 100 : 0,
      };
    })
    .filter((r) => r.devices || r.kasus)
    .sort((a, b) => (a.psm ?? "").localeCompare(b.psm ?? "") || a.region.localeCompare(b.region));

  const cost = cases.reduce((n, c) => n + (c.repairCost ?? 0), 0);

  return {
    devices: { total: devTotal, ...statusCounts, aktifPct: devTotal ? (statusCounts.AKTIF / devTotal) * 100 : 0 },
    cases: { total, active: active.length, done, donePct: total ? (done / total) * 100 : 0, activePct: total ? (active.length / total) * 100 : 0, avgDays, atVendor, cost },
    compare, trend, byStage, byPart, byCategory, causes, topEstates, regionRows,
  };
}

/** Pilihan filter global sesuai cakupan user. */
export async function dashOptions(user: CurrentUser) {
  const regionWhere: Prisma.RegionWhereInput =
    user.role === "ROSIT" ? { id: { in: user.regions.map((r) => r.id) } } : user.role === "ASISTEN_KEBUN" ? { id: user.estate?.region.id ?? "__none__" } : {};
  const regions = await prisma.region.findMany({
    where: regionWhere,
    include: { estates: { include: { divisions: { select: { code: true }, orderBy: { code: "asc" } } }, orderBy: { code: "asc" } } },
    orderBy: { code: "asc" },
  });
  // Asisten hanya boleh memilih estate/divisinya sendiri.
  const ownEstate = user.role === "ASISTEN_KEBUN" ? user.estate?.code : undefined;
  const ownDivision = user.division?.code;
  return {
    psm: [...new Set(regions.map((r) => r.psm).filter((x): x is string => !!x))].sort(),
    regions: regions.map((r) => ({
      code: r.code,
      psm: r.psm,
      estates: r.estates
        .filter((e) => !ownEstate || e.code === ownEstate)
        .map((e) => ({ code: e.code, divisions: e.divisions.map((d) => d.code).filter((d) => !ownDivision || d === ownDivision) })),
    })),
  };
}
