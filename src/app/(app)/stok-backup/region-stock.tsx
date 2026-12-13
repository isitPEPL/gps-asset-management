"use client";

import { useState } from "react";
import { Modal } from "@/components/modal";
import { EmptyState, cn } from "@/components/ui";

type Region = { id: string; code: string; stock: number; target: number; active: number; units: { id: string; imei: string; code: string }[] };

/** Kartu stok ROSIT per region; klik untuk melihat IMEI yang tersedia. */
export function RegionStock({ regions }: { regions: Region[] }) {
  const [open, setOpen] = useState<Region | null>(null);
  return (
    <>
      <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {regions.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setOpen(r)}
            className={cn("rounded-md border px-3 py-2 text-left text-sm hover:border-brand-600", r.stock < r.target ? "border-brand-200 bg-brand-50/40" : "border-slate-200")}
          >
            <span className="flex items-center justify-between">
              <b className="text-slate-900">{r.code}</b>
              <span className={cn("text-xs font-medium", r.stock < r.target ? "text-brand-700" : "text-green-700")}>{r.stock} / {r.target}</span>
            </span>
            <span className="mt-1 block text-xs text-slate-500">{r.active.toLocaleString("id-ID")} unit aktif</span>
          </button>
        ))}
      </div>
      {open && (
        <Modal title={`Stok ROSIT ${open.code}`} subtitle={`${open.units.length} GPS tersedia`} onClose={() => setOpen(null)}>
          {open.units.length === 0 ? (
            <EmptyState>Belum ada GPS tersedia di stok ROSIT region ini.</EmptyState>
          ) : (
            <div className="max-h-96 overflow-auto rounded-md border border-slate-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs font-medium text-slate-600">
                  <tr>
                    <th className="w-12 px-3 py-2">No</th>
                    <th className="px-3 py-2">Region</th>
                    <th className="px-3 py-2">No. IMEI</th>
                    <th className="px-3 py-2">Kode</th>
                  </tr>
                </thead>
                <tbody>
                  {open.units.map((u, i) => (
                    <tr key={u.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                      <td className="px-3 py-2 text-slate-700">{open.code}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{u.imei}</td>
                      <td className="px-3 py-2 text-slate-700">{u.code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
