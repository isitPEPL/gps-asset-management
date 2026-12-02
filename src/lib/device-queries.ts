import "server-only";
import type { DeviceStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { caseScope, deviceScope, type CurrentUser } from "./session";
import { NEEDS_BACKUP_STAGES } from "./device-service";

export const DEVICE_PAGE_SIZE = 15;
const STATUSES: DeviceStatus[] = ["AKTIF", "REPAIR", "BACKUP", "HILANG", "DIGANTI_MENUNGGU", "AFKIR"];

export type DeviceFilters = { q?: string; psm?: string; estate?: string; region?: string; status?: DeviceStatus; page: number; imei?: string };

export function parseDeviceFilters(sp: Record<string, string | string[] | undefined>): DeviceFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : undefined);
  const status = one("status") as DeviceStatus | undefined;
  return {
    q: one("q") || undefined,
    psm: one("psm") || undefined,
    estate: one("estate") || undefined,
    region: one("region") || undefined,
    status: status && STATUSES.includes(status) ? status : undefined,
    page: Math.max(1, Number(one("page") ?? 1) || 1),
    imei: one("imei") || undefined,
  };
}

function deviceWhere(user: CurrentUser, f: DeviceFilters): Prisma.DeviceWhereInput {
  const and: Prisma.DeviceWhereInput[] = [deviceScope(user)];
  if (f.q) and.push({ OR: [{ imei: { contains: f.q } }, { assetNo: { contains: f.q, mode: "insensitive" } }, { division: { contains: f.q, mode: "insensitive" } }, { pemanen: { contains: f.q, mode: "insensitive" } }, { backupCode: { contains: f.q, mode: "insensitive" } }] });
  if (f.estate) and.push({ OR: [{ userEstate: { code: f.estate } }, { ownerEstate: { code: f.estate } }] });
  if (f.region) and.push({ OR: [{ userEstate: { region: { code: f.region } } }, { backupRegion: { code: f.region } }] });
  if (f.psm) and.push({ OR: [{ userEstate: { region: { psm: f.psm } } }, { backupRegion: { psm: f.psm } }] });
  if (f.status) and.push({ status: f.status });
  return { AND: and };
}

export async function listDevices(user: CurrentUser, f: DeviceFilters) {
  const where = deviceWhere(user, f);
  const [total, rows, groups] = await Promise.all([
    prisma.device.count({ where }),
    prisma.device.findMany({
      where,
      include: { userEstate: { include: { region: true } }, ownerEstate: true, backupRegion: true, vendor: true },
      orderBy: [{ kind: "asc" }, { imei: "asc" }],
      skip: (f.page - 1) * DEVICE_PAGE_SIZE,
      take: DEVICE_PAGE_SIZE,
    }),
    prisma.device.groupBy({ by: ["status", "kind"], where: deviceScope(user), _count: { _all: true } }),
  ]);
  const count = (s: DeviceStatus) => groups.filter((g) => g.status === s).reduce((n, g) => n + g._count._all, 0);
  const all = groups.reduce((n, g) => n + g._count._all, 0);
  const backup = groups.filter((g) => g.kind === "BACKUP").reduce((n, g) => n + g._count._all, 0);
  return {
    total,
    rows,
    page: f.page,
    pages: Math.max(1, Math.ceil(total / DEVICE_PAGE_SIZE)),
    stats: { all, operasional: all - backup, backup, byStatus: Object.fromEntries(STATUSES.map((s) => [s, count(s)])) as Record<DeviceStatus, number> },
  };
}
export type DeviceRow = Awaited<ReturnType<typeof listDevices>>["rows"][number];

export async function getDeviceDetail(user: CurrentUser, imei: string) {
  return prisma.device.findFirst({
    where: { AND: [{ imei }, deviceScope(user)] },
    include: {
      userEstate: { include: { region: true } },
      ownerEstate: true,
      backupRegion: true,
      vendor: true,
      replaces: true,
      replacedBy: true,
      events: { orderBy: { occurredAt: "desc" }, include: { case: { select: { id: true, number: true } } } },
      cases: { where: { stage: { notIn: ["SELESAI", "SELESAI_DI_ESTATE"] } }, select: { id: true, number: true, stage: true }, take: 1 },
      replacementFor: { where: { stage: { notIn: ["SELESAI", "SELESAI_DI_ESTATE"] } }, select: { id: true, number: true, stage: true }, take: 1 },
      loans: { where: { returnedAt: null }, include: { estate: true, case: { select: { id: true, number: true } } } },
    },
  });
}

/** Data halaman Stok Backup: unit backup sesuai cakupan, peminjaman aktif, dan kasus yang butuh backup. */
export async function backupOverview(user: CurrentUser, f: { region?: string; estate?: string }) {
  const regionFilter: Prisma.RegionWhereInput =
    user.role === "ROSIT" ? { id: { in: user.regions.map((r) => r.id) } } : user.role === "ASISTEN_KEBUN" ? { id: user.estate?.region.id ?? "__none__" } : {};
  const regions = await prisma.region.findMany({ where: regionFilter, include: { estates: { orderBy: { code: "asc" } } }, orderBy: { code: "asc" } });
  const regionIds = regions.filter((r) => !f.region || r.code === f.region).map((r) => r.id);
  // Asisten hanya melihat stok estatenya sendiri.
  const estateOnly = user.role === "ASISTEN_KEBUN" ? user.estate?.code : f.estate;

  const units = await prisma.device.findMany({
    where: { kind: "BACKUP", backupRegionId: { in: regionIds }, ...(estateOnly ? { backupEstate: { code: estateOnly } } : {}) },
    include: {
      backupRegion: true,
      backupEstate: true,
      loans: { where: { returnedAt: null }, include: { estate: true, case: { select: { id: true, number: true } } } },
    },
    orderBy: [{ backupEstate: { code: "asc" } }, { backupCode: "asc" }],
  });

  const needs = await prisma.case.findMany({
    where: {
      AND: [
        caseScope(user),
        { regionId: { in: regionIds } },
        ...(estateOnly ? [{ estate: { code: estateOnly } }] : []),
        { stage: { in: [...NEEDS_BACKUP_STAGES] } },
        { backupLoans: { none: { returnedAt: null } } },
      ],
    },
    include: { estate: true, device: true },
    orderBy: { reportedAt: "asc" },
  });

  // Ringkasan per estate
  const estates = regions
    .filter((r) => regionIds.includes(r.id))
    .flatMap((r) => r.estates.map((e) => ({ id: e.id, code: e.code, region: r.code, regionId: r.id })))
    .filter((e) => !estateOnly || e.code === estateOnly);
  const perEstate = estates.map((e) => {
    const own = units.filter((u) => u.backupEstateId === e.id);
    return {
      ...e,
      total: own.length,
      available: own.filter((u) => u.status === "BACKUP" && !u.loans.length).length,
      loaned: own.filter((u) => u.loans.length).length,
      needs: needs.filter((c) => c.estateId === e.id).length,
    };
  });

  const loaned = units.filter((u) => u.loans.length).length;
  return {
    regions,
    units,
    needs,
    perEstate,
    stats: {
      total: units.length,
      available: units.filter((u) => u.status === "BACKUP" && !u.loans.length).length,
      loaned,
      needs: needs.length,
      emptyWithNeeds: perEstate.filter((e) => e.needs > 0 && e.available === 0).length,
    },
  };
}
export type BackupUnit = Awaited<ReturnType<typeof backupOverview>>["units"][number];
