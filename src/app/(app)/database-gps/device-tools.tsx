"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Label, Select } from "@/components/ui";
import { Modal } from "@/components/modal";
import { createDeviceAction, importDevicesAction } from "./actions";

const TEMPLATE = "imei,no_aset,jenis,estate,region,pemanen,tgl_install,tgl_garansi\n861234567891001,GPS-SBNE-027,OPERASIONAL,SBNE,,Nama Pemanen,2026-11-01,2026-11-01\n861234567891002,,BACKUP,SBNE,,,2026-11-01,2026-11-01\n";

/** Alat OPTR: tambah satu perangkat dan import CSV. */
export function DeviceTools({ estates }: { estates: string[] }) {
  const [open, setOpen] = useState<"add" | "import" | null>(null);
  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
      <Button type="button" onClick={() => setOpen("add")}>Tambah perangkat</Button>
      <Button type="button" variant="secondary" onClick={() => setOpen("import")}>Import CSV</Button>
      {open === "add" && <AddDevice estates={estates} onClose={() => setOpen(null)} />}
      {open === "import" && <ImportCsv onClose={() => setOpen(null)} />}
    </div>
  );
}

/** KTU: daftarkan GPS baru untuk estatenya sendiri. */
export function RegisterDeviceButton({ estate, divisions }: { estate: string; divisions: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <Button type="button" onClick={() => setOpen(true)}>Daftarkan GPS baru</Button>
      {open && <AddDevice estates={[estate]} fixedEstate={estate} divisions={divisions} onClose={() => setOpen(false)} />}
    </div>
  );
}

function AddDevice({ estates, fixedEstate, divisions, onClose }: { estates: string[]; fixedEstate?: string; divisions?: string[]; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<"OPERASIONAL" | "BACKUP">("OPERASIONAL");
  const [error, setError] = useState("");

  function submit(fd: FormData) {
    const get = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      const res = await createDeviceAction({
        imei: get("imei"), assetNo: get("assetNo"), kind, estateCode: get("estate"), regionCode: get("region"),
        pemanen: get("pemanen"), division: get("division"), installDate: get("installDate"), warrantyStart: get("warrantyStart"),
      });
      if (!res.ok) return setError(res.error);
      toast.success(`Perangkat ${get("imei")} ditambahkan.`);
      onClose();
      router.refresh();
    });
  }

  return (
    <Modal
      title={fixedEstate ? `Daftarkan GPS baru · ${fixedEstate}` : "Tambah perangkat"}
      subtitle={fixedEstate ? "Perangkat langsung aktif tanpa persetujuan." : "Daftarkan GPS operasional baru atau unit backup."}
      onClose={onClose}
    >
      <form action={submit} className="space-y-4">
        <div className="flex gap-4 text-sm">
          {(["OPERASIONAL", "BACKUP"] as const).map((k) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="radio" className="accent-brand-700" checked={kind === k} onChange={() => setKind(k)} /> {k === "OPERASIONAL" ? "Dipakai pemanen" : "Backup estate"}
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label required>IMEI (15 digit)</Label><Input name="imei" inputMode="numeric" maxLength={15} required /></div>
          <div><Label>No. aset</Label><Input name="assetNo" placeholder={kind === "BACKUP" ? "Kode BCK dibuat otomatis" : "GPS-SBNE-027"} /></div>
          {fixedEstate ? (
            <input type="hidden" name="estate" value={fixedEstate} />
          ) : (
            <div>
              <Label required>{kind === "BACKUP" ? "Estate pemilik stok backup" : "Estate"}</Label>
              <Select name="estate" required defaultValue="">
                <option value="" disabled>Pilih estate</option>
                {estates.map((e) => <option key={e}>{e}</option>)}
              </Select>
              {kind === "BACKUP" && <p className="mt-1 text-xs text-slate-500">Disimpan sebagai backup di estate ini.</p>}
            </div>
          )}
          {kind === "OPERASIONAL" && (
            <>
              <div>
                <Label>Divisi</Label>
                {divisions?.length ? (
                  <Select name="division" defaultValue="">
                    <option value="">Tanpa divisi</option>
                    {divisions.map((d) => <option key={d}>{d}</option>)}
                  </Select>
                ) : (
                  <Input name="division" placeholder="mis. SMSE1" />
                )}
              </div>
              <div><Label required={!!fixedEstate}>Pemanen</Label><Input name="pemanen" required={!!fixedEstate} /></div>
            </>
          )}
          {!fixedEstate && <div><Label>Tanggal install</Label><Input name="installDate" type="date" /></div>}
          <div>
            <Label required={!!fixedEstate}>{fixedEstate ? "Tanggal beli" : "Tanggal beli / mulai garansi"}</Label>
            <Input name="warrantyStart" type="date" required={!!fixedEstate} />
            <p className="mt-1 text-xs text-slate-500">{fixedEstate ? "Garansi dihitung 1 tahun dari tanggal ini." : "Kosong = sama dengan tanggal install."}</p>
          </div>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Simpan perangkat"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function ImportCsv({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ created: number; errors: string[] } | null>(null);
  const [error, setError] = useState("");

  async function handle(file: File | undefined) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setError("Ukuran CSV maksimal 2 MB.");
    const text = await file.text();
    start(async () => {
      const res = await importDevicesAction(text);
      if (!res.ok) return setError(res.error);
      setError("");
      setResult({ created: res.created, errors: res.errors });
      if (res.created) router.refresh();
    });
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "template-import-gps.csv" });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal title="Import perangkat dari CSV" subtitle="Satu baris per IMEI. Bisa disimpan dari Excel sebagai CSV." onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-600">
          Kolom: <code>imei, no_aset, jenis, estate, region, pemanen, tgl_install, tgl_garansi</code>. Jenis = OPERASIONAL atau BACKUP; keduanya wajib estate (BACKUP = estate pemilik stok). Tanggal format 2026-11-01 atau 01/11/2026.
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={download}>Unduh template</Button>
          <label className="inline-flex cursor-pointer items-center rounded-md border border-brand-700 bg-brand-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-800">
            {pending ? "Mengimpor..." : "Pilih file CSV"}
            <input type="file" accept=".csv,text/csv" className="hidden" disabled={pending} onChange={(e) => handle(e.target.files?.[0])} />
          </label>
        </div>
        {error && <p className="text-red-600">{error}</p>}
        {result && (
          <div className="space-y-2">
            <p className="font-medium text-slate-900">{result.created} perangkat ditambahkan · {result.errors.length} baris gagal</p>
            {result.errors.length > 0 && (
              <ul className="max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-red-700">
                {result.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
