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
      include: { userEstate: { include: { region: true } }, ownerEstate: true, backupRegion: true, backupEstate: true, vendor: true },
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

/** Target backup = 10% unit operasional (indikator saja, Q69). */
export const BACKUP_TARGET_RATIO = 0.1;
const target = (n: number) => (n > 0 ? Math.max(1, Math.ceil(n * BACKUP_TARGET_RATIO)) : 0);

/**
 * Data halaman Stok Backup (flow stok senior):
 *  backup di estate · stok ROSIT per region · stok dari vendor di OPTR · kasus GPS rusak yang belum diganti backup.
 */
export async function backupOverview(user: CurrentUser, f: { region?: string; estate?: string }) {
  const regionFilter: Prisma.RegionWhereInput =
    user.role === "ROSIT" ? { id: { in: user.regions.map((r) => r.id) } } : user.role === "ASISTEN_KEBUN" ? { id: user.estate?.region.id ?? "__none__" } : {};
  const regions = await prisma.region.findMany({ where: regionFilter, include: { estates: { orderBy: { code: "asc" } } }, orderBy: { code: "asc" } });
  const regionIds = regions.filter((r) => !f.region || r.code === f.region).map((r) => r.id);
  // Asisten hanya melihat backup estatenya sendiri.
  const estateOnly = user.role === "ASISTEN_KEBUN" ? user.estate?.code : f.estate;

  const unitInclude = {
    backupRegion: true,
    backupEstate: true,
    loans: { where: { returnedAt: null }, include: { estate: true, case: { select: { id: true, number: true } } } },
  } satisfies Prisma.DeviceInclude;

  const [units, optrUnits, needs, activeByEstate, rositStock] = await Promise.all([
    prisma.device.findMany({
      where: {
        kind: "BACKUP",
        status: "BACKUP",
        backupRegionId: { in: regionIds },
        ...(estateOnly ? { backupEstate: { code: estateOnly } } : user.role === "ASISTEN_KEBUN" ? { backupEstateId: "__none__" } : {}),
      },
      include: unitInclude,
      orderBy: [{ backupEstate: { code: "asc" } }, { backupCode: "asc" }],
    }),
    user.role === "OPTR"
      ? prisma.device.findMany({ where: { kind: "BACKUP", status: "BACKUP", backupRegionId: null, backupEstateId: null }, orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
    prisma.case.findMany({
      where: {
        AND: [
          caseScope(user),
          { regionId: { in: regionIds } },
          ...(estateOnly ? [{ estate: { code: estateOnly } }] : []),
          { stage: { in: [...NEEDS_BACKUP_STAGES] } },
          { swapDeviceId: null },
          { backupLoans: { none: { returnedAt: null } } },
        ],
      },
      include: { estate: true, device: true },
      orderBy: { reportedAt: "asc" },
    }),
    prisma.device.groupBy({
      by: ["userEstateId"],
      where: { kind: "OPERASIONAL", status: { in: ["AKTIF", "REPAIR"] }, userEstate: { regionId: { in: regionIds } } },
      _count: { _all: true },
    }),
    // Stok ROSIT region tidak ikut filter estate.
    user.role === "ASISTEN_KEBUN"
      ? Promise.resolve([])
      : prisma.device.findMany({
          where: { kind: "BACKUP", status: "BACKUP", backupRegionId: { in: regionIds }, backupEstateId: null, loans: { none: { returnedAt: null } } },
          select: { id: true, imei: true, backupCode: true, backupRegionId: true },
          orderBy: { backupCode: "asc" },
        }),
  ]);
  const activeCount = new Map(activeByEstate.map((g) => [g.userEstateId, g._count._all]));

  const perEstate = regions
    .filter((r) => regionIds.includes(r.id))
    .flatMap((r) => r.estates.map((e) => ({ id: e.id, code: e.code, region: r.code, regionId: r.id })))
    .filter((e) => !estateOnly || e.code === estateOnly)
    .map((e) => {
      const active = activeCount.get(e.id) ?? 0;
      const backup = units.filter((u) => u.backupEstateId === e.id && !u.loans.length).length;
      return { ...e, active, backup, target: target(active), needs: needs.filter((c) => c.estateId === e.id).length };
    });

  const perRegion = regions
    .filter((r) => regionIds.includes(r.id))
    .map((r) => {
      const active = r.estates.reduce((n, e) => n + (activeCount.get(e.id) ?? 0), 0);
      const stock = rositStock.filter((u) => u.backupRegionId === r.id).length;
      return { id: r.id, code: r.code, active, stock, target: target(active) };
    });

  const atEstate = perEstate.reduce((n, e) => n + e.backup, 0);
  return {
    regions,
    units,
    rositStock,
    optrUnits,
    needs,
    perEstate,
    perRegion,
    stats: {
      atEstate,
      atRosit: perRegion.reduce((n, r) => n + r.stock, 0),
      atOptr: optrUnits.length,
      needs: needs.length,
      belowTarget: perEstate.filter((e) => e.backup < e.target).length,
    },
  };
}
export type BackupUnit = Awaited<ReturnType<typeof backupOverview>>["units"][number];
