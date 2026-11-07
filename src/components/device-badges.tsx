import type { DeviceStatus } from "@prisma/client";
import { Badge } from "./ui";

const LABEL: Record<DeviceStatus, string> = {
  AKTIF: "Aktif",
  REPAIR: "Repair",
  BACKUP: "Backup",
  HILANG: "Hilang",
  DIGANTI_MENUNGGU: "Menunggu keputusan",
  AFKIR: "Afkir",
};
const TONE: Record<DeviceStatus, "ok" | "warn" | "bad" | "blue"> = {
  AKTIF: "ok",
  REPAIR: "warn",
  BACKUP: "blue",
  HILANG: "bad",
  DIGANTI_MENUNGGU: "warn",
  AFKIR: "bad",
};

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  return <Badge tone={TONE[status]}>{LABEL[status]}</Badge>;
}

export function deviceStatusLabel(s: DeviceStatus) {
  return LABEL[s];
}
