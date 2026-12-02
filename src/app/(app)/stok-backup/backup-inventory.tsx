"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Input, Label, Select } from "@/components/ui";
import { Modal } from "@/components/modal";
import { returnBackupAction, sendBackupAction } from "./actions";

export type InventoryUnit = {
  id: string;
  imei: string;
  code: string;
  region: { id: string; code: string };
  loan: { id: string; estate: string; sentAt: string; reference: string | null; case: { id: string; number: string } | null } | null;
};
export type NeedCase = { id: string; number: string; estateId: string; estateCode: string; regionId: string; stage: string; imei: string };

export function BackupInventory({
  units,
  needs,
  estatesByRegion,
  canAct,
}: {
  units: InventoryUnit[];
  needs: NeedCase[];
  estatesByRegion: Record<string, { id: string; code: string }[]>;
  canAct: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sending, setSending] = useState<InventoryUnit | null>(null);

  if (units.length === 0) return <EmptyState>Tidak ada unit backup.</EmptyState>;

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
              <th className="px-4 py-2.5">IMEI / No. aset</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Region</th>
              <th className="px-4 py-2.5">Estate / Lokasi</th>
              <th className="px-4 py-2.5">Detail relasi</th>
              {canAct && <th className="px-4 py-2.5 text-right">Tindakan</th>}
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-2.5">
                  <p className="font-medium text-slate-900">{u.imei}</p>
                  <p className="text-xs text-slate-500">{u.code}</p>
                </td>
                <td className="px-4 py-2.5">{u.loan ? <Badge tone="warn">Dipinjam</Badge> : <Badge tone="ok">Siap di ROSIT</Badge>}</td>
                <td className="px-4 py-2.5 text-slate-700">{u.region.code}</td>
                <td className="px-4 py-2.5 text-slate-700">{u.loan ? u.loan.estate : "ROSIT"}</td>
                <td className="px-4 py-2.5 text-slate-700">
                  {u.loan ? (
                    <>
                      {u.loan.case ? <Link href={`/kasus/${u.loan.case.id}`} className="text-brand-700 hover:underline">{u.loan.case.number}</Link> : "Tanpa kasus"}
                      <span className="block text-xs text-slate-500">Dikirim {u.loan.sentAt}{u.loan.reference && ` · ${u.loan.reference}`}</span>
                    </>
                  ) : (
                    <span className="text-slate-500">Siap kirim</span>
                  )}
                </td>
                {canAct && (
                  <td className="px-4 py-2.5 text-right">
                    {u.loan ? (
                      <button className="font-medium text-brand-700 hover:underline disabled:opacity-50" disabled={pending} onClick={() => doReturn(u)}>Catat kembali</button>
                    ) : (
                      <button className="font-medium text-brand-700 hover:underline" onClick={() => setSending(u)}>Kirim backup</button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
        Backup otomatis tercatat kembali saat Asisten Kebun menutup kasus terkait.
      </p>
      {sending && (
        <SendBackupModal
          unit={sending}
          estates={estatesByRegion[sending.region.id] ?? []}
          needs={needs.filter((n) => n.regionId === sending.region.id)}
          onClose={() => setSending(null)}
        />
      )}
    </>
  );
}

function SendBackupModal({ unit, estates, needs, onClose }: { unit: InventoryUnit; estates: { id: string; code: string }[]; needs: NeedCase[]; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [caseId, setCaseId] = useState(needs[0]?.id ?? "");
  const [estateId, setEstateId] = useState(needs[0]?.estateId ?? estates[0]?.id ?? "");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const caseOptions = needs.filter((n) => n.estateId === estateId);

  function submit() {
    if (!estateId) return setError("Pilih estate tujuan.");
    start(async () => {
      const res = await sendBackupAction({ deviceId: unit.id, estateId, caseId: caseId || undefined, reference });
      if (!res.ok) return setError(res.error);
      toast.success(res.message, { description: "Status unit berubah menjadi Dipinjam." });
      onClose();
      router.refresh();
    });
  }

  return (
    <Modal title="Kirim GPS backup ke estate" subtitle={`Kirim unit backup tersedia dari ROSIT ke estate yang perlu. ${unit.code} · Tersedia di ROSIT.`} onClose={onClose}>
      <div className="space-y-4">
        <div><Label>IMEI backup</Label><Input value={unit.imei} disabled /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label>Asal</Label><Input value={`ROSIT · ${unit.region.code}`} disabled /></div>
          <div>
            <Label required>Estate tujuan</Label>
            <Select
              value={estateId}
              onChange={(e) => {
                setEstateId(e.target.value);
                setCaseId(needs.find((n) => n.estateId === e.target.value)?.id ?? "");
              }}
            >
              {estates.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.code}{needs.some((n) => n.estateId === e.id) ? " · butuh backup" : ""}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <Label>Kasus terkait</Label>
          <Select value={caseId} onChange={(e) => setCaseId(e.target.value)}>
            <option value="">Opsional · tanpa kasus</option>
            {caseOptions.map((n) => <option key={n.id} value={n.id}>{n.number} · IMEI {n.imei} · {n.stage}</option>)}
          </Select>
        </div>
        <div><Label>No. surat jalan / kode pengiriman</Label><Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SJ-ROS-04" /><p className="mt-1 text-xs text-slate-500">Tanggal kirim tercatat otomatis.</p></div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="button" className="flex-1" disabled={pending} onClick={submit}>{pending ? "Mengirim..." : "Kirim backup"}</Button>
        </div>
      </div>
    </Modal>
  );
}
