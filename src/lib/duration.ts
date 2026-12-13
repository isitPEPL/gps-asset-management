/** Lama waktu kasus, dihitung per 24 jam. Dipakai di Daftar Kasus dan popup detail. */
const DAY = 86_400_000;

export const msBetween = (from: Date, to: Date) => Math.max(0, to.getTime() - from.getTime());

export function fmtDays(ms: number): string {
  const n = Math.floor(ms / DAY);
  return n < 1 ? "< 1 hari" : `${n} hari`;
}

type Timed = {
  stage: string;
  reportedAt: Date;
  closedAt: Date | null;
  isImported: boolean;
  steps: { submittedAt: Date }[];
  logs: { createdAt: Date }[];
};

const latest = (dates: Date[]) => (dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null);

/** Waktu kasus masuk tahap sekarang: pengiriman tahap terakhir; data impor memakai catatan log terakhir. */
export function stageSince(c: Timed): Date {
  return latest(c.steps.map((s) => s.submittedAt)) ?? (c.isImported ? latest(c.logs.map((l) => l.createdAt)) : null) ?? c.reportedAt;
}

/** Total lapor → selesai (atau sampai sekarang). null = data impor tanpa rentang tanggal. */
export function totalMs(c: Timed, now = new Date()): number | null {
  const ms = msBetween(c.reportedAt, c.closedAt ?? now);
  return c.isImported && c.closedAt && ms === 0 ? null : ms;
}

/**
 * Lama tiap tahap dari urutan pengiriman (tahap yang berulang dijumlahkan).
 * Data impor tidak punya batas tahap yang bisa dipercaya, jadi kosong.
 */
export function stageDurations(c: Timed & { steps: { stage: string; submittedAt: Date }[] }, now = new Date()): Map<string, number> {
  const out = new Map<string, number>();
  if (c.isImported) return out;
  const add = (stage: string, ms: number) => out.set(stage, (out.get(stage) ?? 0) + ms);
  let from = c.reportedAt;
  for (const s of [...c.steps].sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime())) {
    add(s.stage, msBetween(from, s.submittedAt));
    if (s.submittedAt > from) from = s.submittedAt;
  }
  if (!c.closedAt) add(c.stage, msBetween(from, now));
  return out;
}
