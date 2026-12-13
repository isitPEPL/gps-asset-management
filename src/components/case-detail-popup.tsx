"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { getCaseSummaryAction, type CaseSummary } from "@/app/(app)/kasus/actions";
import { Modal } from "./modal";
import { Badge, Button, buttonClass, cn } from "./ui";

/** Tombol "Lihat detail" → popup Detail Laporan (mockup hal. 15). */
export function CaseDetailButton({ caseId, label = "Lihat detail" }: { caseId: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<CaseSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function show() {
    setOpen(true);
    setError("");
    setLoading(true);
    const res = await getCaseSummaryAction(caseId);
    setLoading(false);
    if (res.ok) setData(res.data);
    else setError(res.error);
  }

  return (
    <>
      <button type="button" onClick={show} className="font-medium text-brand-700 hover:underline">
        {label}
      </button>
      {open && (
        <Modal
          title="Detail Laporan"
          subtitle={`Tampilan sesuai peran · Status per ${new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}`}
          onClose={() => setOpen(false)}
          wide
        >
          {loading && !data ? (
            <p className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memuat detail laporan…</p>
          ) : error ? (
            <p className="py-6 text-sm text-red-600">{error}</p>
          ) : data ? (
            <CaseSummaryView c={data} onClose={() => setOpen(false)} />
          ) : null}
        </Modal>
      )}
    </>
  );
}

function CaseSummaryView({ c, onClose }: { c: CaseSummary; onClose: () => void }) {
  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-semibold text-slate-900">{c.number}</p>
          <p className="text-xs text-slate-500">IMEI utama {c.imei}{c.replacementImei && ` · unit ke estate ${c.replacementImei}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.isImported && <Badge tone="info">Data impor</Badge>}
          <Badge tone={c.isFinal ? "ok" : "blue"}>{c.stageLabel}{c.isFinal ? (c.totalDuration ? ` · ${c.totalDuration}` : "") : " · Berjalan"}</Badge>
        </div>
      </div>

      <div className="grid gap-3 rounded-md border border-slate-200 p-4 sm:grid-cols-3">
        <Field k="Estate / Region" v={`${c.estate} · ${c.region}`} />
        <Field k="Pelapor" v={c.reporter} />
        <Field k="Dilaporkan" v={c.reportedAt} />
        <Field k="Divisi" v={c.division ?? "-"} />
        <Field k="Pemanen" v={c.pemanen ?? "-"} />
        <Field k="Kerusakan" v={c.damageType ?? "-"} />
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          {c.category && <Badge tone="warn">{c.category}</Badge>}
          {c.warranty && <Badge tone="info">{c.warranty}</Badge>}
          {c.outcome && <Badge tone="blue">{c.outcome}</Badge>}
          {c.closedAt && <Badge tone="ok">Ditutup {c.closedAt}</Badge>}
        </div>
        {c.isImported && c.chronology && <p className="rounded bg-slate-50 px-3 py-2 text-xs text-slate-600 sm:col-span-3">{c.chronology}</p>}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="font-semibold text-slate-900">Timeline progres laporan</p>
          <p className="text-xs text-slate-500">{c.attachments} lampiran</p>
        </div>
        <ol className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {c.timeline.map((t) => (
            <li key={t.stage} className={cn("flex items-center gap-3 px-3 py-2", t.state === "current" && "bg-brand-50/70")}>
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", t.state === "done" ? "bg-green-600" : t.state === "current" ? "bg-brand-600" : "bg-slate-300")} />
              <span className="w-24 shrink-0 text-xs text-slate-500">{t.date ?? "—"}</span>
              <span className="w-28 shrink-0 font-medium text-slate-800">{t.role}</span>
              <span className="flex-1 text-slate-700">{t.label}</span>
              {t.duration && <span className="shrink-0 text-xs text-slate-500">{t.duration}</span>}
              {t.state === "done" ? <Badge tone="ok">Selesai</Badge> : t.state === "current" ? <Badge tone="blue">Berjalan</Badge> : <Badge tone="info">Belum dijalankan</Badge>}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-slate-500">Alur: Asisten Kebun → ROSIT → OPTR → Vendor → QC OPTR → ROSIT → Asisten Kebun</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-xs text-slate-500">
          {c.isFinal ? "Kasus sudah ditutup." : c.canAct ? `Tahap ${c.stageLabel} menunggu tindakan Anda.` : `Sedang ditangani ${c.owner}. Anda hanya dapat melihat.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Tutup</Button>
          {c.canAct && (
            <Link href={`/kasus/${c.id}/tahap`} className={buttonClass("secondary")}>Kerjakan {c.stageLabel.toLowerCase()}</Link>
          )}
          <Link href={`/kasus/${c.id}`} className={buttonClass("primary")}>Lanjut Laporan</Link>
        </div>
      </div>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{k}</p>
      <p className="font-medium text-slate-900">{v}</p>
    </div>
  );
}
