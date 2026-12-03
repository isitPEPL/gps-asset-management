"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Input, Label, Select, Textarea } from "@/components/ui";
import { Modal } from "@/components/modal";
import { addBackupUnitAction, moveBackupAction, receiveVendorStockAction, returnBackupAction, sendStockToRositAction } from "./actions";

export type InventoryUnit = {
  id: string;
  imei: string;
  code: string;
  /** null = di stok ROSIT region */
  estate: { id: string; code: string } | null;
  region: { id: string; code: string };
  loan: { id: string; estate: string; sentAt: string; reference: string | null; case: { id: string; number: string } | null } | null;
};

export function BackupInventory({
  units,
  estatesByRegion,
  canAct,
}: {
  units: InventoryUnit[];
  estatesByRegion: Record<string, { id: string; code: string }[]>;
  canAct: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [moving, setMoving] = useState<InventoryUnit | null>(null);

  if (units.length === 0) {
    return <EmptyState>Belum ada unit backup. {canAct ? "Tambahkan lewat tombol “Tambah unit backup” di atas." : "ROSIT belum mengisi backup estate ini."}</EmptyState>;
  }

  function doReturn(u: InventoryUnit) {
    if (!u.loan || !window.confirm(`Catat ${u.code} sudah kembali dari ${u.loan.estate}?`)) return;
    start(async () => {
      const res = await returnBackupAction(u.loan!.id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
              <th className="px-4 py-2.5">Kode / IMEI</th>
              <th className="px-4 py-2.5">Lokasi</th>
              <th className="px-4 py-2.5">Region</th>
              <th className="px-4 py-2.5">Status</th>
              {canAct && <th className="px-4 py-2.5 text-right">Tindakan</th>}
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-2.5">
                  <p className="font-medium text-slate-900">{u.code}</p>
                  <p className="text-xs text-slate-500">{u.imei}</p>
                </td>
                <td className="px-4 py-2.5 text-slate-700">{u.estate ? `Backup estate ${u.estate.code}` : `Stok ROSIT`}</td>
                <td className="px-4 py-2.5 text-slate-700">{u.region.code}</td>
                <td className="px-4 py-2.5">
                  {u.loan ? (
                    <>
                      <Badge tone="warn">Dipinjam (model lama)</Badge>
                      <span className="block text-xs text-slate-500">Di {u.loan.estate}{u.loan.case && <> · <Link href={`/kasus/${u.loan.case.id}`} className="text-brand-700 hover:underline">{u.loan.case.number}</Link></>}</span>
                    </>
                  ) : (
                    <Badge tone="ok">Siap pakai</Badge>
                  )}
                </td>
                {canAct && (
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    {u.loan ? (
                      <button className="font-medium text-brand-700 hover:underline disabled:opacity-50" disabled={pending} onClick={() => doReturn(u)}>Catat kembali</button>
                    ) : (
                      <button className="font-medium text-brand-700 hover:underline" onClick={() => setMoving(u)}>{u.estate ? "Pindahkan" : "Kirim ke estate"}</button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {moving && <MoveModal unit={moving} estates={(estatesByRegion[moving.region.id] ?? []).filter((e) => e.id !== moving.estate?.id)} onClose={() => setMoving(null)} />}
    </>
  );
}

function MoveModal({ unit, estates, onClose }: { unit: InventoryUnit; estates: { id: string; code: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [to, setTo] = useState(estates[0]?.id ?? (unit.estate ? "ROSIT" : ""));
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal
      title={unit.estate ? `Pindahkan ${unit.code}` : `Kirim ${unit.code} ke estate`}
      subtitle={unit.estate ? `Pindah ke backup estate lain di ${unit.region.code}, atau tarik kembali ke stok ROSIT.` : `Isi ulang backup estate di region ${unit.region.code} (estimasi ±3 hari).`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div>
          <Label required>Tujuan</Label>
          <Select value={to} onChange={(e) => setTo(e.target.value)}>
            {estates.map((e) => <option key={e.id} value={e.id}>Backup estate {e.code}</option>)}
            {unit.estate && <option value="ROSIT">Kembali ke stok ROSIT {unit.region.code}</option>}
          </Select>
        </div>
        <div>
          <Label>No. surat jalan / kode pengiriman</Label>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SJ-ROS-04" />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button
            type="button"
            disabled={pending || !to}
            onClick={() =>
              start(async () => {
                const res = await moveBackupAction(unit.id, to === "ROSIT" ? null : to, reference);
                if (!res.ok) return setError(res.error);
                toast.success(res.message);
                onClose();
                router.refresh();
              })
            }
          >
            {pending ? "Menyimpan..." : unit.estate ? "Pindahkan" : "Kirim ke estate"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** ROSIT / OPTR menambah unit backup ke stok ROSIT region atau langsung ke backup estate. */
export function AddBackupButton({ regions }: { regions: { code: string; estates: string[] }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function submit(fd: FormData) {
    const get = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      const res = await addBackupUnitAction({ imei: get("imei"), location: get("location"), assetNo: get("assetNo"), warrantyStart: get("warrantyStart") });
      if (!res.ok) return setError(res.error);
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => { setError(""); setOpen(true); }}>+ Tambah unit backup</Button>
      {open && (
        <Modal title="Tambah unit backup" subtitle="Catat unit backup yang sudah ada. Kode BCK dibuat otomatis." onClose={() => setOpen(false)}>
          <form action={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label required>IMEI (15 digit)</Label><Input name="imei" inputMode="numeric" maxLength={15} required /></div>
              <div>
                <Label required>Lokasi</Label>
                <Select name="location" required defaultValue="">
                  <option value="" disabled>Pilih lokasi</option>
                  <optgroup label="Stok ROSIT (region)">
                    {regions.map((r) => <option key={r.code} value={`R:${r.code}`}>Stok ROSIT {r.code}</option>)}
                  </optgroup>
                  <optgroup label="Backup di estate">
                    {regions.flatMap((r) => r.estates.map((e) => <option key={e} value={`E:${e}`}>Backup {e} · {r.code}</option>))}
                  </optgroup>
                </Select>
              </div>
              <div><Label>No. aset</Label><Input name="assetNo" /></div>
              <div><Label>Tanggal beli / mulai garansi</Label><Input name="warrantyStart" type="date" /></div>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Tambah"}</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Q70: OPTR mencatat stok pengganti yang diterima dari vendor. */
export function ReceiveVendorButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function submit(fd: FormData) {
    start(async () => {
      const res = await receiveVendorStockAction({ imeis: String(fd.get("imeis") ?? ""), reference: String(fd.get("reference") ?? "") });
      if (!res.ok) return setError(res.error);
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" onClick={() => { setError(""); setOpen(true); }}>+ Terima stok dari vendor</Button>
      {open && (
        <Modal title="Terima stok dari vendor" subtitle="Unit tercatat di OPTR. Setelah dicek, kirim ke ROSIT (estimasi ±7 hari)." onClose={() => setOpen(false)}>
          <form action={submit} className="space-y-4">
            <div>
              <Label required>IMEI (satu per baris)</Label>
              <Textarea name="imeis" rows={6} required placeholder={"867530912345678\n867530912345679"} />
            </div>
            <div>
              <Label>No. surat jalan vendor</Label>
              <Input name="reference" placeholder="SJ-CAVEO-12" />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Catat penerimaan"}</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Q70: daftar stok dari vendor di OPTR; OPTR memilih unit lalu mengirim ke ROSIT region. */
export function OptrStockPanel({ units, regions }: { units: { id: string; imei: string; received: string }[]; regions: { id: string; code: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<string[]>([]);
  const [region, setRegion] = useState(regions[0]?.id ?? "");
  const [reference, setReference] = useState("");

  if (!units.length) return <EmptyState>Tidak ada stok dari vendor yang menunggu dikirim ke ROSIT.</EmptyState>;
  const all = selected.length === units.length;

  return (
    <div className="space-y-3 p-4">
      <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
        <label className="flex items-center gap-2 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
          <input type="checkbox" className="accent-brand-700" checked={all} onChange={() => setSelected(all ? [] : units.map((u) => u.id))} /> Pilih semua ({units.length})
        </label>
        {units.map((u) => (
          <label key={u.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <input
              type="checkbox"
              className="accent-brand-700"
              checked={selected.includes(u.id)}
              onChange={(e) => setSelected((s) => (e.target.checked ? [...s, u.id] : s.filter((x) => x !== u.id)))}
            />
            <span className="font-medium text-slate-900">{u.imei}</span>
            <span className="text-xs text-slate-500">diterima {u.received}</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label>Kirim ke ROSIT</Label>
          <Select value={region} onChange={(e) => setRegion(e.target.value)} className="w-auto">
            {regions.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
          </Select>
        </div>
        <div className="min-w-[180px] flex-1">
          <Label>No. surat jalan</Label>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SJ-OPTR-07" />
        </div>
        <Button
          type="button"
          disabled={pending || !selected.length || !region}
          onClick={() =>
            start(async () => {
              const res = await sendStockToRositAction({ deviceIds: selected, regionId: region, reference });
              if (!res.ok) return void toast.error(res.error);
              toast.success(res.message);
              setSelected([]);
              router.refresh();
            })
          }
        >
          {pending ? "Mengirim..." : `Kirim ${selected.length || ""} unit ke ROSIT`}
        </Button>
      </div>
    </div>
  );
}
