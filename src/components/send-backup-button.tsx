"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { getEstateStockAction, moveBackupAction, sendBackupAction, type StockUnit } from "@/app/(app)/stok-backup/actions";
import { Modal } from "./modal";
import { Button, Input, Label, buttonClass } from "./ui";

/**
 * ROSIT mengirim GPS backup milik estate ke estate tsb untuk kasus GPS rusak.
 * Bila stok estate habis, bisa ambil dari estate lain di region yang sama (dipindah dulu, lalu dikirim).
 */
export function SendBackupButton({
  caseId, caseNumber, estateId, estateCode, label = "Kirim backup", variant = "primary", className,
}: {
  caseId?: string; caseNumber?: string; estateId: string; estateCode: string; label?: string; variant?: "primary" | "secondary"; className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stock, setStock] = useState<{ own: StockUnit[]; others: StockUnit[] } | null>(null);
  const [unitId, setUnitId] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  async function show() {
    setOpen(true);
    setError("");
    setLoading(true);
    const res = await getEstateStockAction(estateId);
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setStock({ own: res.own, others: res.others });
    setUnitId(res.own[0]?.id ?? "");
  }

  function submit() {
    if (!unitId || !stock) return setError("Pilih unit backup.");
    const fromOther = stock.others.find((u) => u.id === unitId);
    start(async () => {
      if (fromOther) {
        const mv = await moveBackupAction(unitId, estateId);
        if (!mv.ok) return setError(mv.error);
      }
      const res = await sendBackupAction({ deviceId: unitId, estateId, caseId, reference });
      if (!res.ok) return setError(res.error);
      toast.success(res.message, { description: "Status unit berubah menjadi Dipinjam." });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button type="button" onClick={show} className={buttonClass(variant, className ?? "px-3 py-1.5 text-xs")}>{label}</button>
      {open && (
        <Modal title="Kirim GPS backup ke estate" subtitle={`${caseNumber ? `${caseNumber} · ` : ""}Estate ${estateCode} · stok dipegang ROSIT`} onClose={() => setOpen(false)}>
          {loading ? (
            <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memuat stok…</p>
          ) : stock ? (
            <div className="space-y-4">
              <div>
                <Label required>Unit backup</Label>
                {stock.own.length === 0 && stock.others.length === 0 ? (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Stok backup di region ini kosong. Tambahkan unit backup lewat halaman Stok Backup.
                  </p>
                ) : (
                  <select className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                    <option value="">Pilih unit</option>
                    {stock.own.length > 0 && (
                      <optgroup label={`Stok ${estateCode} (${stock.own.length} tersedia)`}>
                        {stock.own.map((u) => <option key={u.id} value={u.id}>{u.code} · IMEI {u.imei}</option>)}
                      </optgroup>
                    )}
                    {stock.others.length > 0 && (
                      <optgroup label="Dari estate lain di region (dipindah ke estate ini)">
                        {stock.others.map((u) => <option key={u.id} value={u.id}>{u.code} · milik {u.estateCode ?? "-"} · IMEI {u.imei}</option>)}
                      </optgroup>
                    )}
                  </select>
                )}
                {stock.own.length === 0 && stock.others.length > 0 && (
                  <p className="mt-1 text-xs text-amber-700">Stok {estateCode} habis. Unit dari estate lain akan dipindah menjadi stok {estateCode} lalu dikirim.</p>
                )}
              </div>
              <div>
                <Label>No. surat jalan / kode pengiriman</Label>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SJ-ROS-04" />
                <p className="mt-1 text-xs text-slate-500">Tanggal kirim tercatat otomatis. Unit kembali ke stok saat kasus ditutup.</p>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex gap-2 border-t border-slate-100 pt-4">
                <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
                <Button type="button" className="flex-1" disabled={pending || !unitId} onClick={submit}>{pending ? "Mengirim..." : "Kirim backup"}</Button>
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
