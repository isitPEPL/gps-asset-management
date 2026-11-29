import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { auth } from "./auth";
import { prisma } from "./db";
import { isRole, type Role } from "./roles";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  jabatan: string | null;
  estate: { id: string; code: string; name: string; region: { id: string; code: string } } | null;
  regions: { id: string; code: string; estates: { id: string; code: string }[] }[];
  vendor: { id: string; name: string } | null;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      estate: { include: { region: true } },
      regions: { include: { estates: true }, orderBy: { code: "asc" } },
      vendor: true,
    },
  });
  if (!u || !isRole(u.role)) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    jabatan: u.jabatan,
    estate: u.estate
      ? { id: u.estate.id, code: u.estate.code, name: u.estate.name, region: { id: u.estate.region.id, code: u.estate.region.code } }
      : null,
    regions: u.regions.map((r) => ({ id: r.id, code: r.code, estates: r.estates.map((e) => ({ id: e.id, code: e.code })) })),
    vendor: u.vendor ? { id: u.vendor.id, name: u.vendor.name } : null,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Filter kasus yang boleh dilihat user:
 *  Asisten Kebun → estatenya; ROSIT → region-regionnya; OPTR → semua;
 *  Vendor → kasus yang pernah diteruskan ke vendor.
 */
export function caseScope(user: CurrentUser): Prisma.CaseWhereInput {
  switch (user.role) {
    case "ASISTEN_KEBUN":
      return { estateId: user.estate?.id ?? "__none__" };
    case "ROSIT":
      return { regionId: { in: user.regions.map((r) => r.id) } };
    case "OPTR":
      return {};
    case "VENDOR":
      // Kasus yang pernah diteruskan ke vendor: lewat aplikasi (step SEND_TO_VENDOR),
      // sedang/sudah melewati tahap vendor, atau kasus impor yang pernah ditangani vendor.
      return {
        OR: [
          { steps: { some: { action: "SEND_TO_VENDOR" } } },
          { stage: { in: ["PERBAIKAN_VENDOR", "QC_OPTR", "ROSIT_PASCA_QC"] } },
          { isImported: true, logs: { some: { role: "VENDOR" } } },
        ],
      };
  }
}

/** Filter perangkat yang boleh dilihat user. */
export function deviceScope(user: CurrentUser): Prisma.DeviceWhereInput {
  switch (user.role) {
    case "ASISTEN_KEBUN":
      return { OR: [{ ownerEstateId: user.estate?.id ?? "__none__" }, { userEstateId: user.estate?.id ?? "__none__" }] };
    case "ROSIT": {
      const regionIds = user.regions.map((r) => r.id);
      return {
        OR: [
          { ownerEstate: { regionId: { in: regionIds } } },
          { userEstate: { regionId: { in: regionIds } } },
          { backupRegionId: { in: regionIds } },
        ],
      };
    }
    case "OPTR":
      return {};
    case "VENDOR":
      return { vendorId: user.vendor?.id ?? "__none__" };
  }
}

/** Label wilayah untuk sidebar. */
export function scopeLabel(user: CurrentUser): { title: string; line1: string; line2: string } {
  switch (user.role) {
    case "ASISTEN_KEBUN":
      return { title: "WILAYAH", line1: user.estate?.code ?? "-", line2: user.estate ? `Region ${user.estate.region.code} · Estate ${user.estate.code}` : "" };
    case "ROSIT":
      return {
        title: "WILAYAH",
        line1: user.regions.map((r) => r.code).join(", ") || "-",
        line2: user.regions.flatMap((r) => r.estates.map((e) => e.code)).join(" · "),
      };
    case "OPTR":
      return { title: "WILAYAH", line1: "Semua region", line2: "Seluruh region dan estate" };
    case "VENDOR":
      return { title: "VENDOR AKTIF", line1: user.vendor?.name ?? "-", line2: `GPS dilaporkan dan diteruskan ke ${user.vendor?.name ?? "vendor"}` };
  }
}
