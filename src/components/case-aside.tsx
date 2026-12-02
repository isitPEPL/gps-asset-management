import type { CaseDetail } from "@/lib/case-service";
import { fmtDate, fmtDateTime, fmtRupiah } from "@/lib/format";
import { warrantyDaysLeft, warrantyEnd } from "@/lib/warranty";
import { OUTCOME_LABEL, WARRANTY_LABEL } from "@/lib/checklists";
import { Badge, Card, CardHeader } from "./ui";

export function DeviceCard({ c }: { c: CaseDetail }) {
  const active = c.replacementDevice ?? c.device;
  return (
    <Card>
      <CardHeader title="Perangkat terpilih" />
      <div className="space-y-1.5 p-5 text-sm">
        <p className="font-semibold text-slate-900">{c.number}</p>
        <p className="text-slate-700">IMEI {c.device.imei}</p>
        {c.replacementDevice && <p className="text-brand-700">IMEI pengganti {c.replacementDevice.imei}</p>}
        <p className="text-slate-700">No. aset {active.assetNo ?? c.device.assetNo ?? "-"} · Estate {c.estate.code}</p>
        <p className="text-slate-700">Pemanen: {c.pemanen ?? "-"} · {c.region.code}</p>
        {c.damageType && <p className="text-slate-700">Kerusakan: {c.damageType}</p>}
        <p className="text-slate-500">Dilaporkan: {fmtDateTime(c.reportedAt)}</p>
      </div>
    </Card>
  );
}

export function WarrantyCard({ c }: { c: CaseDetail }) {
  const dev = c.replacementDevice ?? c.device;
  const start = dev.warrantyStart;
  const left = warrantyDaysLeft(start);
  return (
    <Card>
      <CardHeader title="Ringkasan garansi" subtitle={c.replacementDevice ? "Unit pengganti" : undefined} />
      <div className="space-y-2 p-5 text-sm">
        <p className="text-slate-500">Tanggal pembelian / penggantian: {fmtDate(start)}</p>
        <p className="text-slate-500">Tanggal berakhir: {start ? fmtDate(warrantyEnd(start)) : "-"}</p>
        <div className={`rounded-md border px-3 py-2 ${left ? "border-brand-200 bg-brand-50" : "border-red-200 bg-red-50"}`}>
          <p className="text-xs text-slate-600">Sisa garansi</p>
          <p className={`text-xl font-semibold ${left ? "text-brand-700" : "text-red-700"}`}>{left === null ? "Tidak diketahui" : left === 0 ? "Habis" : `${left} Hari`}</p>
        </div>
        {c.warrantyStatus && (
          <p>
            Keputusan vendor: <Badge tone={c.warrantyStatus === "COVER" ? "ok" : "warn"}>{WARRANTY_LABEL[c.warrantyStatus]}</Badge>
            {c.repairCost !== null && <span className="ml-2 text-slate-700">{fmtRupiah(c.repairCost)}</span>}
          </p>
        )}
        {c.outcome && <p className="text-slate-700">Hasil: <Badge tone="blue">{OUTCOME_LABEL[c.outcome]}</Badge></p>}
      </div>
    </Card>
  );
}
