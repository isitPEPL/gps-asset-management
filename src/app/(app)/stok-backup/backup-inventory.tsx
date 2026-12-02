"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Input, Label, Select } from "@/components/ui";
import { Modal } from "@/components/modal";
import { SendBackupButton } from "@/components/send-backup-button";
import { addBackupUnitAction, moveBackupAction, returnBackupAction } from "./actions";

export type InventoryUnit = {
  id: string;
  imei: string;
  code: string;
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
    return <EmptyState>Belum ada unit backup. {canAct ? "Tambahkan lewat tombol “Tambah unit backup” di atas." : "ROSIT belum menambahkan stok untuk estate ini."}</EmptyState>;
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
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
              <th className="px-4 py-2.5">Kode / IMEI</th>
              <th className="px-4 py-2.5">Milik estate</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Lokasi sekarang</th>
              <th className="px-4 py-2.5">Kasus terkait</th>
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
                <td className="px-4 py-2.5 text-slate-700">{u.estate?.code ?? <span className="text-slate-400">(region {u.region.code})</span>}</td>
                <td className="px-4 py-2.5">{u.loan ? <Badge tone="warn">Dipinjam</Badge> : <Badge tone="ok">Siap di ROSIT</Badge>}</td>
                <td className="px-4 py-2.5 text-slate-700">
                  {u.loan ? `Di ${u.loan.estate}` : `ROSIT ${u.region.code}`}
                  {u.loan && <span className="block text-xs text-slate-500">Dikirim {u.loan.sentAt}{u.loan.reference && ` · ${u.loan.reference}`}</span>}
                </td>
                <td className="px-4 py-2.5">
                  {u.loan?.case ? <Link href={`/kasus/${u.loan.case.id}`} className="text-brand-700 hover:underline">{u.loan.case.number}</Link> : <span className="text-slate-400">-</span>}
                </td>
                {canAct && (
                  <td className="space-x-3 whitespace-nowrap px-4 py-2.5 text-right">
                    {u.loan ? (
                      <button className="font-medium text-brand-700 hover:underline disabled:opacity-50" disabled={pending} onClick={() => doReturn(u)}>Catat kembali</button>
                    ) : (
                      <>
                        {u.estate && <SendBackupButton estateId={u.estate.id} estateCode={u.estate.code} label="Kirim" variant="secondary" />}
                        <button className="font-medium text-slate-600 hover:underline" onClick={() => setMoving(u)}>Pindahkan</button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">Backup otomatis tercatat kembali ke stok saat Asisten menutup kasus terkait.</p>
      {moving && <MoveModal unit={moving} estates={(estatesByRegion[moving.region.id] ?? []).filter((e) => e.id !== moving.estate?.id)} onClose={() => setMoving(null)} />}
    </>
  );
}

function MoveModal({ unit, estates, onClose }: { unit: InventoryUnit; estates: { id: string; code: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [to, setTo] = useState(estates[0]?.id ?? "");
  const [error, setError] = useState("");
  return (
    <Modal title={`Pindahkan ${unit.code}`} subtitle={`Pindah stok ke estate lain di region ${unit.region.code}. Kode backup ikut berganti.`} onClose={onClose}>
      <div className="space-y-4">
        <div>
          <Label required>Estate tujuan</Label>
          <Select value={to} onChange={(e) => setTo(e.target.value)}>
            {estates.map((e) => <option key={e.id} value={e.id}>{e.code}</option>)}
          </Select>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button
            type="button"
            disabled={pending || !to}
            onClick={() =>
              start(async () => {
                const res = await moveBackupAction(unit.id, to);
                if (!res.ok) return setError(res.error);
                toast.success(res.message);
                onClose();
                router.refresh();
              })
            }
          >
            {pending ? "Memindahkan..." : "Pindahkan"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** ROSIT / OPTR menambah unit backup ke stok sebuah estate. */
export function AddBackupButton({ estates }: { estates: { code: string; region: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function submit(fd: FormData) {
    const get = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      const res = await addBackupUnitAction({ imei: get("imei"), estateCode: get("estate"), assetNo: get("assetNo"), warrantyStart: get("warrantyStart") });
      if (!res.ok) return setError(res.error);
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" onClick={() => { setError(""); setOpen(true); }}>+ Tambah unit backup</Button>
      {open && (
        <Modal title="Tambah unit backup" subtitle="Unit cadangan milik estate, dipegang ROSIT. Kode BCK dibuat otomatis." onClose={() => setOpen(false)}>
          <form action={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label required>IMEI (15 digit)</Label><Input name="imei" inputMode="numeric" maxLength={15} required /></div>
              <div>
                <Label required>Milik estate</Label>
                <Select name="estate" required defaultValue="">
                  <option value="" disabled>Pilih estate</option>
                  {estates.map((e) => <option key={e.code} value={e.code}>{e.code} · {e.region}</option>)}
                </Select>
              </div>
              <div><Label>No. aset</Label><Input name="assetNo" /></div>
              <div><Label>Tanggal beli / mulai garansi</Label><Input name="warrantyStart" type="date" /></div>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Tambah ke stok"}</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
