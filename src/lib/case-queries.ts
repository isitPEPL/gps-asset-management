import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { caseScope, type CurrentUser } from "./session";
import { STAGES, type Stage } from "./workflow";

export const PAGE_SIZE = 10;
const FINAL: Stage[] = ["SELESAI", "SELESAI_DI_ESTATE"];
const AFTER_VENDOR: Stage[] = ["PERBAIKAN_VENDOR", "QC_OPTR", "ROSIT_PASCA_QC", "PENERIMAAN", "SELESAI"];

export type CaseFilters = {
  q?: string;
  region?: string;
  estate?: string;
  stage?: string;
  status?: "aktif" | "selesai" | "";
  garansi?: string;
  /** Drill-down dari dashboard */
  psm?: string;
  divisi?: string;
  bagian?: string;
  kategori?: string;
  mine?: boolean;
  /** Hanya kasus yang tahapnya dipegang role user */
  giliran?: boolean;
  page?: number;
};

export const OWNED_STAGES: Record<string, Stage[]> = {
  ASISTEN_KEBUN: ["PENGECEKAN_AWAL", "PENERIMAAN"],
  KTU: [],
  ROSIT: ["VERIFIKASI_ROSIT", "ROSIT_PASCA_QC"],
  OPTR: ["PEMERIKSAAN_OPTR", "QC_OPTR"],
  VENDOR: ["PERBAIKAN_VENDOR"],
};

export function parseFilters(sp: Record<string, string | string[] | undefined>): CaseFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const status = one("status");
  return {
    q: one("q")?.trim() || undefined,
    region: one("region") || undefined,
    estate: one("estate") || undefined,
    stage: one("stage") && (STAGES as readonly string[]).includes(one("stage")!) ? one("stage") : undefined,
    status: status === "aktif" || status === "selesai" ? status : "",
    garansi: one("garansi") || undefined,
    giliran: one("giliran") === "1",
    psm: one("psm") || undefined,
    divisi: one("divisi") || undefined,
    bagian: one("bagian") || undefined,
    kategori: one("kategori") || undefined,
    page: Math.max(1, Number(one("page") ?? 1) || 1),
  };
}

function where(user: CurrentUser, f: CaseFilters): Prisma.CaseWhereInput {
  const and: Prisma.CaseWhereInput[] = [caseScope(user)];
  if (f.mine) and.push({ reporterId: user.id });
  if (f.giliran) and.push({ stage: { in: OWNED_STAGES[user.role] } });
  if (f.q) {
    and.push({
      OR: [
        { number: { contains: f.q, mode: "insensitive" } },
        { device: { imei: { contains: f.q } } },
        { replacementDevice: { imei: { contains: f.q } } },
        { pemanen: { contains: f.q, mode: "insensitive" } },
      ],
    });
  }
  if (f.region) and.push({ region: { code: f.region } });
  if (f.psm) and.push({ region: { psm: f.psm } });
  if (f.divisi) and.push({ OR: [{ device: { division: f.divisi } }, { replacementDevice: { division: f.divisi } }] });
  if (f.bagian) and.push(f.bagian === "Tidak diketahui" ? { OR: [{ damageType: null }, { damageType: "Tidak diketahui" }] } : { damageType: f.bagian });
  if (f.kategori) and.push({ damageCategory: f.kategori === "BELUM" ? null : f.kategori });
  if (f.estate) and.push({ estate: { code: f.estate } });
  if (f.stage) and.push({ stage: f.stage as Stage });
  if (f.status === "aktif") and.push({ stage: { notIn: FINAL } });
  if (f.status === "selesai") and.push({ stage: { in: FINAL } });
  if (f.garansi === "BELUM") and.push({ warrantyStatus: null });
  else if (f.garansi) and.push({ warrantyStatus: f.garansi as "COVER" | "VOID" | "NO_WARRANTY" });
  return { AND: and };
}

export async function listCases(user: CurrentUser, f: CaseFilters) {
  const w = where(user, f);
  const page = f.page ?? 1;
  const [total, rows] = await Promise.all([
    prisma.case.count({ where: w }),
    prisma.case.findMany({
      where: w,
      include: {
        device: true,
        replacementDevice: true,
        estate: true,
        region: true,
        reporter: true,
        steps: { select: { submittedAt: true }, orderBy: { submittedAt: "desc" }, take: 1 },
        logs: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return { total, rows, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
export type CaseRow = Awaited<ReturnType<typeof listCases>>["rows"][number];

export async function caseStats(user: CurrentUser, opts: { mine?: boolean } = {}) {
  const base: Prisma.CaseWhereInput = { AND: [caseScope(user), opts.mine ? { reporterId: user.id } : {}] };
  // Satu query groupBy (lebih cepat daripada banyak count terpisah).
  const groups = await prisma.case.groupBy({ by: ["stage", "isDraft"], where: base, _count: { _all: true } });
  const sum = (pred: (g: (typeof groups)[number]) => boolean) => groups.filter(pred).reduce((n, g) => n + g._count._all, 0);
  const total = sum(() => true);
  const done = sum((g) => FINAL.includes(g.stage as Stage));
  return {
    total,
    done,
    active: total - done,
    vendor: sum((g) => AFTER_VENDOR.includes(g.stage as Stage) && !FINAL.includes(g.stage as Stage)),
    atVendor: sum((g) => g.stage === "PERBAIKAN_VENDOR"),
    draft: sum((g) => g.isDraft),
    /** Kasus yang tahapnya dipegang role user */
    queue: sum((g) => OWNED_STAGES[user.role].includes(g.stage as Stage)),
  };
}

/** Kasus yang sedang menunggu aksi role ini (tahap dipegang role user). */
export async function myQueueCount(user: CurrentUser) {
  return prisma.case.count({ where: { AND: [caseScope(user), { stage: { in: OWNED_STAGES[user.role] } }] } });
}

/** Pilihan region & estate untuk filter, sesuai cakupan user. */
export async function filterOptions(user: CurrentUser): Promise<{ regions: string[]; estates: string[] }> {
  if (user.role === "ASISTEN_KEBUN" || user.role === "KTU") return { regions: user.estate ? [user.estate.region.code] : [], estates: user.estate ? [user.estate.code] : [] };
  if (user.role === "ROSIT") return { regions: user.regions.map((r) => r.code), estates: user.regions.flatMap((r) => r.estates.map((e) => e.code)).sort() };
  const regions = await prisma.region.findMany({ orderBy: { code: "asc" }, include: { estates: { orderBy: { code: "asc" } } } });
  return { regions: regions.map((r) => r.code), estates: regions.flatMap((r) => r.estates.map((e) => e.code)) };
}
