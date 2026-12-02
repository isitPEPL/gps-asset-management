"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Label } from "@/components/ui";
import { Modal } from "@/components/modal";
import { updateDeviceAction } from "./actions";

/** OPTR: lengkapi No. aset, divisi, tanggal install & tanggal beli (garansi). */
export function EditDeviceButton({
  device,
  onDone,
}: {
  device: { id: string; imei: string; assetNo: string | null; division: string | null; installDate: string | null; warrantyStart: string | null };
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();

  function submit(fd: FormData) {
    const get = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      const res = await updateDeviceAction(device.id, {
        assetNo: get("assetNo"), division: get("division"), installDate: get("installDate"), warrantyStart: get("warrantyStart"),
      });
      if (!res.ok) return setError(res.error);
      toast.success(`Data IMEI ${device.imei} diperbarui.`);
      setOpen(false);
      router.refresh();
      onDone?.();
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" className="mt-3 w-full" onClick={() => setOpen(true)}>Edit perangkat</Button>
      {open && (
        <Modal title={`Edit perangkat · ${device.imei}`} subtitle="Lengkapi data yang belum ada di data sumber." onClose={() => setOpen(false)}>
          <form action={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label>No. aset</Label><Input name="assetNo" defaultValue={device.assetNo ?? ""} placeholder="GPS-SMSE-001" /></div>
              <div><Label>Divisi</Label><Input name="division" defaultValue={device.division ?? ""} placeholder="SMSE1" /></div>
              <div><Label>Tanggal install</Label><Input name="installDate" type="date" defaultValue={device.installDate ?? ""} /></div>
              <div>
                <Label>Tanggal beli / mulai garansi</Label>
                <Input name="warrantyStart" type="date" defaultValue={device.warrantyStart ?? ""} />
                <p className="mt-1 text-xs text-slate-500">Garansi 1 tahun dihitung dari tanggal ini.</p>
              </div>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Simpan"}</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
