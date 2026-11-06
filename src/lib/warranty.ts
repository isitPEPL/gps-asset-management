/** Aturan garansi: 1 tahun sejak tanggal beli/penggantian. Perbaikan tidak memperpanjang. */
export type WarrantyStatus = "COVER" | "VOID" | "NO_WARRANTY";

const DAY = 24 * 60 * 60 * 1000;

export function warrantyEnd(start: Date): Date {
  const end = new Date(start);
  end.setFullYear(end.getFullYear() + 1);
  return end;
}

/** Sisa hari garansi (0 bila habis, null bila tanggal tidak diketahui). */
export function warrantyDaysLeft(start: Date | null | undefined, today = new Date()): number | null {
  if (!start) return null;
  return Math.max(0, Math.ceil((warrantyEnd(start).getTime() - today.getTime()) / DAY));
}

/**
 * Saran status garansi untuk Vendor (keputusan akhir tetap di Vendor):
 *  - Human Error (user factor)               → NO_WARRANTY
 *  - Device factor, garansi masih berlaku    → COVER
 *  - Device factor, garansi habis            → VOID
 */
export function suggestWarranty(category: string | null | undefined, start: Date | null | undefined, today = new Date()): WarrantyStatus | null {
  if (!category) return null;
  if (category === "HUMAN_ERROR") return "NO_WARRANTY";
  const left = warrantyDaysLeft(start, today);
  if (left === null) return null;
  return left > 0 ? "COVER" : "VOID";
}
