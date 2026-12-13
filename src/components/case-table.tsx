import Link from "next/link";
import type { CaseRow } from "@/lib/case-queries";
import { STAGE_LABEL, STAGE_OWNER, type Stage } from "@/lib/workflow";
import { WARRANTY_LABEL } from "@/lib/checklists";
import { fmtDate } from "@/lib/format";
import { fmtDays, msBetween, stageSince, totalMs } from "@/lib/duration";
import { Badge, EmptyState, buttonClass } from "./ui";
import { CaseDetailButton } from "./case-detail-popup";

export function StageBadge({ stage, isDraft, duration }: { stage: Stage; isDraft?: boolean; duration?: string }) {
  if (isDraft && stage === "PENGECEKAN_AWAL") return <Badge tone="info">Draft</Badge>;
  if (stage === "SELESAI" || stage === "SELESAI_DI_ESTATE") return <Badge tone="ok">{STAGE_LABEL[stage]}{duration && ` · ${duration}`}</Badge>;
  if (stage === "PERBAIKAN_VENDOR") return <Badge tone="warn">{STAGE_LABEL[stage]}</Badge>;
  return <Badge tone="blue">{STAGE_LABEL[stage]}</Badge>;
}

type Column = "region" | "estate" | "pelapor" | "kerusakan" | "garansi" | "tahap" | "lama";

const finalDuration = (c: CaseRow) => {
  const ms = c.closedAt ? totalMs(c) : null;
  return ms === null ? undefined : fmtDays(ms);
};

export function CaseTable({ rows, columns, emptyText = "Belum ada laporan." }: { rows: CaseRow[]; columns: Column[]; emptyText?: string }) {
  if (rows.length === 0) return <EmptyState>{emptyText}</EmptyState>;
  const has = (c: Column) => columns.includes(c);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
            <th className="px-4 py-2.5">Kasus / IMEI</th>
            {has("region") && <th className="px-4 py-2.5">Region</th>}
            {has("estate") && <th className="px-4 py-2.5">Estate</th>}
            {has("pelapor") && <th className="px-4 py-2.5">Pelapor</th>}
            {has("kerusakan") && <th className="px-4 py-2.5">Kerusakan</th>}
            {has("garansi") && <th className="px-4 py-2.5">Garansi</th>}
            {has("tahap") && <th className="px-4 py-2.5">Tahap</th>}
            {has("lama") && <th className="px-4 py-2.5">Durasi</th>}
            <th className="px-4 py-2.5 text-right">Tindakan</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
              <td className="px-4 py-3">
                <p className="font-medium text-slate-900">{c.number}</p>
                <p className="text-xs text-slate-500">{c.replacementDevice?.imei ?? c.device.imei}</p>
              </td>
              {has("region") && <td className="px-4 py-3 text-slate-700">{c.region.code}</td>}
              {has("estate") && <td className="px-4 py-3 text-slate-700">{c.estate.code}</td>}
              {has("pelapor") && (
                <td className="px-4 py-3">
                  <p className="text-slate-900">{c.reporter.name}</p>
                  <p className="text-xs text-slate-500">{fmtDate(c.reportedAt)}</p>
                </td>
              )}
              {has("kerusakan") && <td className="px-4 py-3 text-slate-700">{c.damageType ?? "-"}</td>}
              {has("garansi") && <td className="px-4 py-3 text-slate-700">{c.warrantyStatus ? WARRANTY_LABEL[c.warrantyStatus] : "Belum dicek"}</td>}
              {has("tahap") && (
                <td className="px-4 py-3">
                  <StageBadge stage={c.stage as Stage} isDraft={c.isDraft} duration={finalDuration(c)} />
                </td>
              )}
              {has("lama") && (
                <td className="whitespace-nowrap px-4 py-3">
                  {c.closedAt ? (
                    <p className="text-slate-500">{finalDuration(c) ? `total ${finalDuration(c)}` : "-"}</p>
                  ) : (
                    <>
                      <p className="text-slate-900" title="Durasi di status sekarang">{fmtDays(msBetween(stageSince(c), new Date()))}</p>
                      <p className="text-xs text-slate-500">total {fmtDays(totalMs(c) ?? 0)}</p>
                    </>
                  )}
                </td>
              )}
              <td className="px-4 py-3 text-right">
                <CaseDetailButton caseId={c.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pages, total, shown, basePath, params }: { page: number; pages: number; total: number; shown: number; basePath: string; params: Record<string, string | undefined> }) {
  const href = (p: number) => {
    const sp = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    sp.set("page", String(p));
    return `${basePath}?${sp.toString()}`;
  };
  const from = total === 0 ? 0 : (page - 1) * 10 + 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
      <span>
        Menampilkan {from}–{from + shown - 1 < from ? from : from + shown - 1} dari {total} laporan
      </span>
      <div className="flex items-center gap-1">
        {page > 1 && <Link className={buttonClass("secondary", "px-2.5 py-1 text-xs")} href={href(page - 1)}>Sebelumnya</Link>}
        <span className="px-2">Halaman {page} dari {pages}</span>
        {page < pages && <Link className={buttonClass("secondary", "px-2.5 py-1 text-xs")} href={href(page + 1)}>Berikutnya</Link>}
      </div>
    </div>
  );
}

export function ownerLabel(stage: Stage) {
  const o = STAGE_OWNER[stage];
  return o ? { ASISTEN_KEBUN: "Asisten Kebun", KTU: "KTU", ROSIT: "ROSIT", OPTR: "OPTR", VENDOR: "Vendor" }[o] : "-";
}
