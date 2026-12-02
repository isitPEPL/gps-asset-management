"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/modal";
import { Badge, Card, CardHeader, buttonClass, cn } from "@/components/ui";
import { DeviceStatusBadge } from "@/components/device-badges";
import { getDeviceHistoryAction, type DeviceHistory } from "./actions";
import { DecisionButtons } from "./decision-buttons";
import { EditDeviceButton } from "./edit-device";

type Ctx = { open: (imei: string) => void; loading: string | null; selected: string | null };
const HistoryCtx = createContext<Ctx>({ open: () => {}, loading: null, selected: null });

/** Popup "Riwayat perangkat" untuk Database GPS. `initialImei` = buka otomatis (tautan ?imei=). */
export function DeviceHistoryProvider({ children, isOptr, initialImei }: { children: React.ReactNode; isOptr: boolean; initialImei?: string }) {
  const [imei, setImei] = useState<string | null>(null);
  const [data, setData] = useState<DeviceHistory | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const open = useCallback(async (target: string) => {
    setImei(target);
    setLoading(target);
    setError("");
    const res = await getDeviceHistoryAction(target);
    setLoading(null);
    if (res.ok) setData(res.data);
    else {
      setData(null);
      setError(res.error);
    }
  }, []);

  useEffect(() => {
    if (initialImei) void open(initialImei);
  }, [initialImei, open]);

  const close = () => {
    setImei(null);
    setData(null);
  };

  return (
    <HistoryCtx.Provider value={{ open, loading, selected: imei }}>
      {children}
      {imei && (
        <Modal title="Riwayat perangkat" subtitle={`IMEI ${imei}`} onClose={close} extraWide>
          {loading && !data ? (
            <p className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memuat riwayat…</p>
          ) : error ? (
            <p className="py-6 text-sm text-red-600">{error}</p>
          ) : data ? (
            <HistoryView d={data} isOptr={isOptr} reload={() => open(data.imei)} openImei={open} />
          ) : null}
        </Modal>
      )}
    </HistoryCtx.Provider>
  );
}

function HistoryView({ d, isOptr, reload, openImei }: { d: DeviceHistory; isOptr: boolean; reload: () => void; openImei: (imei: string) => void }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
      <Card className="h-fit">
        <CardHeader title={`IMEI ${d.imei}`} />
        <div className="space-y-1.5 p-4 text-sm text-slate-700">
          <p>No. aset: {d.assetNo ?? "-"}{d.backupCode && ` · ${d.backupCode}`}</p>
          <p>Lokasi: {d.location}</p>
          <p>Divisi: {d.division ?? "-"}{d.psm && ` · PSM ${d.psm}`}</p>
          <p>Pemanen: {d.pemanen ?? "-"}</p>
          <p>Kepemilikan: {d.ownership ?? "-"}</p>
          <p>Vendor: {d.vendor ?? "-"}</p>
          <p>Tgl instalasi: {d.installDate ?? "-"}</p>
          <p>Garansi: {d.warrantyText}</p>
          <div className="pt-1"><DeviceStatusBadge status={d.status as never} /></div>
          {d.replaces && (
            <p className="text-xs text-slate-500">Menggantikan IMEI <button className="text-brand-700 hover:underline" onClick={() => openImei(d.replaces!)}>{d.replaces}</button></p>
          )}
          {d.replacedBy && (
            <p className="text-xs text-slate-500">Digantikan oleh IMEI <button className="text-brand-700 hover:underline" onClick={() => openImei(d.replacedBy!)}>{d.replacedBy}</button></p>
          )}
          {d.loans.map((l) => <p key={l} className="text-xs text-ink-800">{l}</p>)}
          {d.activeCase && (
            <div className="pt-2">
              <Badge tone="warn">Kasus aktif {d.activeCase.number} · {d.activeCase.stage}</Badge>
              <Link href={`/kasus/${d.activeCase.id}`} className={buttonClass("primary", "mt-3 w-full")}>Buka detail kasus</Link>
            </div>
          )}
          {isOptr && d.status === "DIGANTI_MENUNGGU" && <DecisionButtons deviceId={d.id} imei={d.imei} onDone={reload} />}
          {isOptr && (
            <EditDeviceButton
              device={{ id: d.id, imei: d.imei, assetNo: d.assetNo, division: d.division, installDate: d.installDateIso, warrantyStart: d.warrantyStartIso }}
              onDone={reload}
            />
          )}
        </div>
      </Card>
      <Card>
        <CardHeader title="Riwayat perangkat" subtitle="Terbaru di atas" />
        {d.events.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">Belum ada riwayat.</p>
        ) : (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[440px] text-sm">
              <thead className="sticky top-0 bg-slate-50">
                <tr className="border-b border-slate-200 text-left text-xs text-slate-600">
                  <th className="px-4 py-2">Tanggal</th>
                  <th className="px-4 py-2">Perubahan / aktivitas</th>
                </tr>
              </thead>
              <tbody>
                {d.events.map((e) => (
                  <tr key={e.id} className="border-b border-slate-100 align-top last:border-0">
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">{e.at}</td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {e.text}
                      {e.caseId && <Link href={`/kasus/${e.caseId}`} className="ml-2 text-xs text-brand-700 hover:underline">{e.caseNumber}</Link>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/** Baris tabel yang bisa diklik di mana saja untuk membuka popup riwayat. */
export function SelectableRow({ imei, children }: { imei: string; children: React.ReactNode }) {
  const { open, selected } = useContext(HistoryCtx);
  return (
    <tr
      onClick={() => open(imei)}
      className={cn(
        "group cursor-pointer border-b border-l-4 border-b-slate-100 transition-colors last:border-b-0",
        selected === imei ? "border-l-brand-600 bg-brand-50/80" : "border-l-transparent hover:bg-slate-50",
      )}
    >
      {children}
    </tr>
  );
}

/** Kolom tindakan: "Lihat riwayat" → "Memuat…". */
export function RiwayatCell({ imei }: { imei: string }) {
  const { loading } = useContext(HistoryCtx);
  if (loading === imei) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat…
      </span>
    );
  }
  return <span className="font-medium text-brand-700 group-hover:underline">Lihat riwayat</span>;
}
