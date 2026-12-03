"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { getRefillStockAction, moveBackupAction, swapBackupAction, type StockUnit } from "@/app/(app)/stok-backup/actions";
import { Modal } from "./modal";
import { Button, Input, Label, buttonClass } from "./ui";

const selectClass = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

/**
 * ROSIT mengisi ulang backup estate dari stok ROSIT region (flow senior, estimasi ±H+3, tanpa SLA).
 * Bila stok ROSIT kosong, bisa ambil backup estate lain di region yang sama (Q64, sementara).
 */
export function RefillBackupButton({
  estateId, estateCode, label = "Isi ulang backup", variant = "primary", className,
}: {
  estateId: string; estateCode: string; label?: string; variant?: "primary" | "secondary"; className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stock, setStock] = useState<{ rosit: StockUnit[]; others: StockUnit[] } | null>(null);
  const [unitId, setUnitId] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  async function show() {
    setOpen(true);
    setError("");
    setLoading(true);
    const res = await getRefillStockAction(estateId);
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setStock({ rosit: res.rosit, others: res.others });
    setUnitId(res.rosit[0]?.id ?? "");
  }

  function submit() {
    if (!unitId) return setError("Pilih unit backup.");
    start(async () => {
      const res = await moveBackupAction(unitId, estateId, reference);
      if (!res.ok) return setError(res.error);
      toast.success(res.message, { description: `Backup ${estateCode} bertambah 1 unit.` });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button type="button" onClick={show} className={buttonClass(variant, className ?? "px-3 py-1.5 text-xs")}>{label}</button>
      {open && (
        <Modal title={`Isi ulang backup ${estateCode}`} subtitle="ROSIT mengirim unit dari stok region ke estate (estimasi ±3 hari)." onClose={() => setOpen(false)}>
          {loading ? (
            <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memuat stok…</p>
          ) : stock ? (
            <div className="space-y-4">
              <div>
                <Label required>Unit dari stok</Label>
                {stock.rosit.length === 0 && stock.others.length === 0 ? (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Stok ROSIT di region ini kosong. Tunggu kiriman stok dari OPTR, atau tambahkan unit lewat halaman Stok Backup.
                  </p>
                ) : (
                  <select className={selectClass} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                    <option value="">Pilih unit</option>
                    {stock.rosit.length > 0 && (
                      <optgroup label={`Stok ROSIT (${stock.rosit.length} tersedia)`}>
                        {stock.rosit.map((u) => <option key={u.id} value={u.id}>{u.code} · IMEI {u.imei}</option>)}
                      </optgroup>
                    )}
                    {stock.others.length > 0 && (
                      <optgroup label="Backup estate lain di region (dipindah)">
                        {stock.others.map((u) => <option key={u.id} value={u.id}>{u.code} · dari {u.estateCode ?? "-"} · IMEI {u.imei}</option>)}
                      </optgroup>
                    )}
                  </select>
                )}
              </div>
              <div>
                <Label>No. surat jalan / kode pengiriman</Label>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SJ-ROS-04" />
                <p className="mt-1 text-xs text-slate-500">Tanggal kirim tercatat otomatis di riwayat unit.</p>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex gap-2 border-t border-slate-100 pt-4">
                <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
                <Button type="button" className="flex-1" disabled={pending || !unitId} onClick={submit}>{pending ? "Mengirim..." : "Kirim ke estate"}</Button>
              </div>
            </div>
          ) : (
            <p className="py-4 text-sm text-red-600">{error}</p>
          )}
        </Modal>
      )}
    </>
  );
}

/** Q65: Asisten langsung mengganti GPS rusak pemanen dengan backup estate (permanen). */
export function SwapBackupButton({
  caseId, caseNumber, estateCode, units, className,
}: {
  caseId: string; caseNumber: string; estateCode: string; units: { id: string; code: string; imei: string }[]; className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" onClick={() => { setError(""); setOpen(true); }} className={buttonClass("primary", className)}>Ganti dengan backup estate</button>
      {open && (
        <Modal title="Ganti dengan backup estate" subtitle={`${caseNumber} · backup ${estateCode}`} onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <div>
              <Label required>Unit backup</Label>
              <select className={selectClass} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                {units.map((u) => <option key={u.id} value={u.id}>{u.code} · IMEI {u.imei}</option>)}
              </select>
              <p className="mt-1 text-xs text-slate-500">Unit ini langsung dan seterusnya dipakai pemanen. GPS rusak tetap diproses, lalu masuk stok backup ROSIT.</p>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
              <Button
                type="button"
                className="flex-1"
                disabled={pending || !unitId}
                onClick={() =>
                  start(async () => {
                    const res = await swapBackupAction(caseId, unitId);
                    if (!res.ok) return setError(res.error);
                    toast.success(res.message);
                    setOpen(false);
                    router.refresh();
                  })
                }
              >
                {pending ? "Menyimpan..." : "Pakai backup ini"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
