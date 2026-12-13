"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { getRefillStockAction, refillBackupAction, swapBackupAction, type StockUnit } from "@/app/(app)/stok-backup/actions";
import { Modal } from "./modal";
import { Button, Label, buttonClass } from "./ui";

const selectClass = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

/**
 * ROSIT / OPTR mengisi ulang backup estate: centang beberapa IMEI dari stok ROSIT region lalu kirim.
 * Backup estate lain di region yang sama juga bisa dipindah (Q64, sementara).
 * Tanpa `estateId`, estate tujuan dipilih di popup.
 */
export function RefillBackupButton({
  estateId, estateCode, estates, label = "Isi ulang backup", variant = "primary", className,
}: {
  estateId?: string; estateCode?: string; estates?: { id: string; code: string; region: string }[];
  label?: string; variant?: "primary" | "secondary"; className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(estateId ?? "");
  const [loading, setLoading] = useState(false);
  const [stock, setStock] = useState<{ region: string; rosit: StockUnit[]; others: StockUnit[] } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const targetCode = estates?.find((e) => e.id === target)?.code ?? estateCode ?? "";
  const regions = [...new Set((estates ?? []).map((e) => e.region))];

  async function load(id: string) {
    setTarget(id);
    setSelected([]);
    setStock(null);
    setError("");
    if (!id) return;
    setLoading(true);
    const res = await getRefillStockAction(id);
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setStock({ region: res.region, rosit: res.rosit, others: res.others });
  }

  function show() {
    setOpen(true);
    load(estateId ?? "");
  }

  function submit() {
    start(async () => {
      const res = await refillBackupAction(selected, target);
      if (!res.ok) return setError(res.error);
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  const rows = stock ? [...stock.rosit, ...stock.others] : [];

  return (
    <>
      <button type="button" onClick={show} className={buttonClass(variant, className ?? "px-3 py-1.5 text-xs")}>{label}</button>
      {open && (
        <Modal
          title={targetCode ? `Isi ulang backup ${targetCode}` : "Isi ulang backup estate"}
          subtitle="Centang unit dari stok ROSIT region, lalu kirim ke estate (estimasi ±3 hari)."
          onClose={() => setOpen(false)}
          wide
        >
          <div className="space-y-4">
            {estates && (
              <div>
                <Label required>Estate tujuan</Label>
                <select className={selectClass} value={target} onChange={(e) => load(e.target.value)}>
                  <option value="">Pilih estate</option>
                  {regions.map((r) => (
                    <optgroup key={r} label={`Region ${r}`}>
                      {estates.filter((e) => e.region === r).map((e) => <option key={e.id} value={e.id}>{e.code}</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}
            {loading && <p className="flex items-center gap-2 py-4 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memuat stok…</p>}
            {stock && rows.length === 0 && (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Stok ROSIT di region {stock.region} kosong. Tunggu kiriman stok dari OPTR, atau tambahkan unit lewat halaman Stok Backup.
              </p>
            )}
            {stock && rows.length > 0 && (
              <div className="max-h-80 overflow-auto rounded-md border border-slate-200">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-left text-xs font-medium text-slate-600">
                    <tr>
                      <th className="w-20 px-3 py-2">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="accent-brand-700"
                            aria-label="Pilih semua stok ROSIT"
                            checked={stock.rosit.length > 0 && stock.rosit.every((u) => selected.includes(u.id))}
                            onChange={(e) => setSelected(e.target.checked ? stock.rosit.slice(0, 50).map((u) => u.id) : [])}
                          />
                          No
                        </label>
                      </th>
                      <th className="px-3 py-2">Region</th>
                      <th className="px-3 py-2">Estate</th>
                      <th className="px-3 py-2">No. IMEI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((u, i) => (
                      <tr key={u.id} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              className="accent-brand-700"
                              aria-label={`Pilih IMEI ${u.imei}`}
                              checked={selected.includes(u.id)}
                              onChange={(e) => setSelected((s) => (e.target.checked ? [...s, u.id] : s.filter((x) => x !== u.id)))}
                            />
                            {i + 1}
                          </label>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{stock.region}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {u.estateCode ? <>dipindah dari <b>{u.estateCode}</b> ke {targetCode}</> : targetCode}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">{u.imei}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="button" className="flex-1" disabled={pending || !selected.length} onClick={submit}>
                {pending ? "Mengirim..." : selected.length ? `Kirim ${selected.length} unit` : "Kirim"}
              </Button>
            </div>
          </div>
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
