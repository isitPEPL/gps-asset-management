const TZ = "Asia/Jakarta";

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ });
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const date = new Date(d);
  return `${fmtDate(date)}, ${date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: TZ })} WIB`;
}

export function fmtRupiah(n: number | null | undefined): string {
  if (n === null || n === undefined) return "-";
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}
