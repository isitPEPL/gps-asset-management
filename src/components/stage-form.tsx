"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveDraftAction, submitStepAction } from "@/app/(app)/kasus/actions";
import type { ChecklistItem, ChecklistValue } from "@/lib/checklists";
import { DAMAGE_CATEGORIES, DAMAGE_TYPES, WARRANTY_LABEL } from "@/lib/checklists";
import { FILE_FIELDS, pathList, type AttachmentInput, type FileField, type StepPayload } from "@/lib/stage-forms";
import type { Action, Stage } from "@/lib/workflow";
import { suggestWarranty } from "@/lib/warranty";
import { FileUploader } from "./file-uploader";
import { Badge, Button, Card, CardHeader, Input, Label, Select, Textarea, cn } from "./ui";

export type StageFormProps = {
  caseId: string;
  caseNumber: string;
  stage: Stage;
  items: ChecklistItem[];
  actions: { action: Action; label: string; tone: "primary" | "secondary" | "danger" }[];
  draft: StepPayload | null;
  device: { imei: string; assetNo: string | null; estate: string; pemanen: string | null; warrantyStart: string | null };
  userName: string;
  /** IMEI unit pengganti yang sudah tercatat (putaran QC sebelumnya) */
  replacementImei?: string | null;
  /** Backup estate yang tersedia untuk langsung mengganti GPS rusak (Berita Acara, Q65) */
  backupUnits?: { id: string; code: string; imei: string }[];
  aside?: React.ReactNode;
};

const NOTES_LABEL: Partial<Record<Stage, { label: string; required?: boolean; placeholder?: string }>> = {
  PENGECEKAN_AWAL: { label: "Catatan pengecekan", placeholder: "Tulis hasil pengecekan di estate." },
  VERIFIKASI_ROSIT: { label: "Catatan ROSIT", placeholder: "Hasil pemeriksaan teknis awal." },
  PEMERIKSAAN_OPTR: { label: "Temuan teknis", required: true },
  PERBAIKAN_VENDOR: { label: "Catatan vendor" },
  QC_OPTR: { label: "Catatan QC", required: true },
  ROSIT_PASCA_QC: { label: "Catatan pemeriksaan", required: true, placeholder: "Tulis hasil pencocokan IMEI, kondisi fisik, kelengkapan dan uji tracking." },
  PENERIMAAN: { label: "Catatan penerimaan" },
};

const PHOTO_LABEL: Partial<Record<Stage, { label: string; required?: boolean; button: string }>> = {
  PEMERIKSAAN_OPTR: { label: "Bukti pemeriksaan", button: "Tambah lampiran" },
  PERBAIKAN_VENDOR: { label: "Dokumen / foto perbaikan", button: "Tambah lampiran" },
  QC_OPTR: { label: "Bukti QC", button: "Tambah lampiran" },
  ROSIT_PASCA_QC: { label: "Foto / bukti pemeriksaan", required: true, button: "Tambah foto" },
  PENERIMAAN: { label: "Bukti setelah terima", button: "Tambah lampiran" },
};

const TONE_BADGE = { ok: "ok", warn: "warn", bad: "bad", info: "info" } as const;

export function StageForm(props: StageFormProps) {
  const { caseId, stage, items, actions, draft, device } = props;
  const router = useRouter();
  const [pending, start] = useTransition();

  const [checklist, setChecklist] = useState<ChecklistValue>(
    () => draft?.checklist ?? Object.fromEntries(items.map((i) => [i.key, { checked: false, result: i.options[0].value }])),
  );
  const [notes, setNotes] = useState(draft?.notes ?? "");
  const [data, setData] = useState<Record<string, unknown>>(
    () =>
      draft?.data ??
      (stage === "PENGECEKAN_AWAL"
        ? { pemanen: device.pemanen ?? "" }
        : stage === "PERBAIKAN_VENDOR"
          ? { hasil: "DAPAT" }
          : stage === "PENERIMAAN"
            ? { receivedBy: props.userName, receivedAt: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16) }
            : {}),
  );
  const [attachments, setAttachments] = useState<AttachmentInput[]>(draft?.attachments ?? []);
  const [baOpen, setBaOpen] = useState(false);

  const set = (k: string, v: unknown) => setData((d) => ({ ...d, [k]: v }));
  const payload = (): StepPayload => ({ checklist, notes, data: data as StepPayload["data"], attachments });

  const suggestion = useMemo(
    () => (stage === "PERBAIKAN_VENDOR" ? suggestWarranty(data.damageCategory as string, device.warrantyStart ? new Date(device.warrantyStart) : null) : null),
    [stage, data.damageCategory, device.warrantyStart],
  );

  function saveDraft() {
    start(async () => {
      const res = await saveDraftAction(caseId, payload());
      if (res.ok) toast.success("Draft disimpan.");
      else toast.error(res.error);
    });
  }

  function submit(action: Action, label: string) {
    if (!window.confirm(`${label}?\n\nSetelah dikirim, isian tahap ini dikunci dan tercatat di log aktivitas.`)) return;
    start(async () => {
      const res = await submitStepAction(caseId, action, payload());
      if (res.ok) {
        toast.success(`${props.caseNumber}: ${label} berhasil.`);
        router.push(`/kasus/${caseId}`);
        router.refresh();
      } else toast.error(res.error, { duration: 8000 });
    });
  }

  /** Lampiran per kategori: daftar path disimpan di data[field]. */
  const fileField = (field: FileField) => {
    const paths = pathList(data[field]);
    return {
      value: attachments.filter((a) => paths.includes(a.path)),
      onChange: (next: AttachmentInput[]) => {
        setAttachments((all) => [...all.filter((a) => !paths.includes(a.path)), ...next]);
        set(field, next.map((a) => a.path).join("\n"));
      },
    };
  };
  const categorised = (Object.keys(FILE_FIELDS) as FileField[]).flatMap((k) => pathList(data[k]));

  const notesCfg = NOTES_LABEL[stage];
  const photoCfg = PHOTO_LABEL[stage];

  const checklistBlock = items.length > 0 && (
    <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
      {items.map((item) => {
        const v = checklist[item.key] ?? { checked: false, result: item.options[0].value };
        const tone = item.options.find((o) => o.value === v.result)?.tone ?? "info";
        return (
          <div key={item.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <label className="flex min-w-0 flex-1 items-start gap-2.5 text-sm text-slate-800">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-brand-700"
                checked={v.checked}
                onChange={(e) => setChecklist((c) => ({ ...c, [item.key]: { ...v, checked: e.target.checked } }))}
              />
              <span>
                {item.label}
                {item.hint && <span className="block text-xs text-slate-500">{item.hint}</span>}
              </span>
            </label>
            {v.checked ? (
              <div className="flex items-center gap-2">
                <Badge tone={TONE_BADGE[tone]}>{v.result}</Badge>
                <Select
                  aria-label={`Hasil ${item.label}`}
                  className="w-auto py-1 text-xs"
                  value={v.result}
                  onChange={(e) => setChecklist((c) => ({ ...c, [item.key]: { ...v, result: e.target.value } }))}
                >
                  {item.options.map((o) => <option key={o.value}>{o.value}</option>)}
                </Select>
              </div>
            ) : (
              <Badge tone="info">Belum dicek</Badge>
            )}
          </div>
        );
      })}
    </div>
  );

  const notesBlock = notesCfg && (
    <div>
      <Label required={notesCfg.required}>{notesCfg.label}</Label>
      <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={notesCfg.placeholder} />
    </div>
  );

  const photoBlock = photoCfg && (
    <div>
      <Label required={photoCfg.required}>{photoCfg.label}</Label>
      <FileUploader caseId={caseId} value={attachments} onChange={setAttachments} buttonLabel={photoCfg.button} disabled={pending} />
    </div>
  );

  const actionButtons = (filter?: (a: Action) => boolean) =>
    actions
      .filter((a) => !filter || filter(a.action))
      .map((a) => (
        <Button key={a.action} type="button" variant={a.tone} disabled={pending} onClick={() => submit(a.action, a.label)}>
          {a.label}
        </Button>
      ));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader title={MAIN_TITLE[stage] ?? "Isian tahap"} />
        <div className="space-y-5 p-5">
          {checklistBlock}

          {stage === "PERBAIKAN_VENDOR" && (
            <VendorFields data={data} set={set} suggestion={suggestion} existingReplacement={props.replacementImei} />
          )}

          {stage === "PENERIMAAN" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label required>Diterima oleh</Label>
                <Input value={String(data.receivedBy ?? "")} onChange={(e) => set("receivedBy", e.target.value)} />
              </div>
              <div>
                <Label required>Waktu penerimaan</Label>
                <Input type="datetime-local" value={String(data.receivedAt ?? "")} onChange={(e) => set("receivedAt", e.target.value)} />
              </div>
            </div>
          )}

          {notesBlock}
          {photoBlock}
          {stage === "VERIFIKASI_ROSIT" && (
            <div>
              <Label required>
                Upload <mark className="rounded bg-amber-100 px-1 font-semibold text-amber-900">Bukti GPS</mark> dan <mark className="rounded bg-amber-100 px-1 font-semibold text-amber-900">Surat Terima</mark>
              </Label>
              <FileUploader caseId={caseId} {...fileField("rositProofPaths")} buttonLabel="Upload" disabled={pending} />
              <p className="mt-1 text-xs text-slate-500">Wajib sebelum dikirim ke OPTR. Boleh lebih dari satu file.</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {stage === "PENGECEKAN_AWAL" ? (
              <>
                {actionButtons((a) => a === "RESOLVE_AT_ESTATE")}
                <Button type="button" disabled={pending} onClick={() => setBaOpen(true)}>
                  Belum teratasi → Buat Berita Acara
                </Button>
              </>
            ) : (
              <>
                {actionButtons()}
                <Button type="button" variant="ghost" disabled={pending} onClick={saveDraft}>
                  Simpan draft
                </Button>
              </>
            )}
          </div>
        </div>
      </Card>

      <div className="space-y-5">{props.aside}</div>

      {baOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-16" role="dialog" aria-modal>
          <Card className="w-full max-w-3xl shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Berita Acara</h2>
                <p className="text-xs text-slate-500">Lengkapi laporan gangguan perangkat untuk verifikasi ROSIT.</p>
              </div>
              <button className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-50" onClick={() => setBaOpen(false)} aria-label="Tutup">
                ×
              </button>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-sm font-semibold text-slate-900">Laporan kerusakan · {props.caseNumber}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label required>IMEI</Label><Input value={device.imei} disabled /></div>
                <div><Label>No. aset</Label><Input value={device.assetNo ?? "-"} disabled /></div>
                <div><Label required>Pemanen</Label><Input value={String(data.pemanen ?? "")} onChange={(e) => set("pemanen", e.target.value)} /></div>
                <div><Label required>Estate</Label><Input value={device.estate} disabled /></div>
              </div>
              <div>
                <Label required>Jenis Kerusakan</Label>
                <Select value={String(data.damageType ?? "")} onChange={(e) => set("damageType", e.target.value)}>
                  <option value="">Pilih jenis kerusakan</option>
                  {DAMAGE_TYPES.map((t) => <option key={t}>{t}</option>)}
                </Select>
              </div>
              <div>
                <Label required>Kronologi</Label>
                <Textarea value={String(data.chronology ?? "")} onChange={(e) => set("chronology", e.target.value)} placeholder="Waktu kejadian, gejala, dan langkah yang sudah dilakukan." />
              </div>
              <div className="rounded-md border border-brand-100 bg-brand-50/60 p-4">
                <Label>Ganti langsung dengan backup estate</Label>
                {props.backupUnits?.length ? (
                  <>
                    <Select value={String(data.swapBackupId ?? "")} onChange={(e) => set("swapBackupId", e.target.value)}>
                      <option value="">Tidak, belum diganti</option>
                      {props.backupUnits.map((u) => <option key={u.id} value={u.id}>{u.code} · IMEI {u.imei}</option>)}
                    </Select>
                    <p className="mt-1 text-xs text-slate-600">Unit backup langsung dan seterusnya dipakai pemanen. GPS rusak dikirim ke ROSIT dan nanti masuk stok backup ROSIT; ROSIT mengisi ulang backup estate.</p>
                  </>
                ) : (
                  <p className="text-xs text-slate-600">Backup estate {device.estate} sedang kosong. Bisa diganti nanti dari halaman kasus setelah ROSIT mengisi ulang.</p>
                )}
              </div>
              <div>
                <Label required>Berita Acara bertanda tangan manager kebun</Label>
                <FileUploader
                  caseId={caseId}
                  {...fileField("baPath")}
                  multiple={false}
                  buttonLabel="Upload file"
                  hint="PDF / Word · Maks. 5 MB"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  disabled={pending}
                />
              </div>
              <div>
                <Label>Foto kerusakan (opsional)</Label>
                <FileUploader
                  caseId={caseId}
                  value={attachments.filter((a) => !categorised.includes(a.path))}
                  onChange={(next) => setAttachments((all) => [...all.filter((a) => categorised.includes(a.path)), ...next])}
                  hint="JPG / PNG · Maks. 5 MB per foto · Foto dikompres otomatis."
                  accept="image/jpeg,image/png"
                  disabled={pending}
                />
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <Button type="button" variant="secondary" disabled={pending} onClick={saveDraft}>Simpan draft</Button>
                {actionButtons((a) => a === "SEND_TO_ROSIT")}
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

const MAIN_TITLE: Partial<Record<Stage, string>> = {
  PENGECEKAN_AWAL: "Checklist pengecekan awal",
  VERIFIKASI_ROSIT: "Pemeriksaan teknis awal",
  PEMERIKSAAN_OPTR: "Pemeriksaan ulang OPTR",
  PERBAIKAN_VENDOR: "Pekerjaan perbaikan",
  QC_OPTR: "Pengujian pascaperbaikan",
  ROSIT_PASCA_QC: "Checklist pemeriksaan pasca-QC",
  PENERIMAAN: "Daftar pemeriksaan penerimaan",
};

const OUTCOMES = [
  { value: "KEMBALI", label: "Perbaiki & kembalikan unit yang sama", hint: "GPS Kembali · unit tetap milik estate pemilik. Proses lebih lama." },
  { value: "BEREDAR", label: "Kirim unit dari stok region", hint: "GPS Beredar · estate menerima unit lain di region yang sama; unit lama masuk stok setelah diperbaiki." },
  { value: "BARU", label: "Ganti unit baru", hint: "Penggantian · unit baru dengan garansi baru 1 tahun." },
] as const;

function VendorFields({ data, set, suggestion, existingReplacement }: { data: Record<string, unknown>; set: (k: string, v: unknown) => void; suggestion: "COVER" | "VOID" | "NO_WARRANTY" | null; existingReplacement?: string | null }) {
  const ws = data.warrantyStatus as string | undefined;
  const outcome = data.outcome as string | undefined;
  const costNote =
    outcome === "KEMBALI" ? "Dibebankan ke estate pemilik unit (GPS Kembali)."
    : outcome === "BEREDAR" ? "Dibebankan ke estate pengguna terakhir unit (GPS Beredar)."
    : outcome === "BARU" ? "Pembelian unit baru dibebankan ke estate kasus."
    : "Estate yang dibebani mengikuti hasil perbaikan di atas.";
  return (
    <div className="space-y-4">
      <div>
        <Label required>Hasil perbaikan</Label>
        <div className="flex gap-4 text-sm">
          {[["DAPAT", "Dapat diperbaiki"], ["TIDAK_DAPAT", "Tidak dapat diperbaiki"]].map(([v, l]) => (
            <label key={v} className="flex items-center gap-1.5">
              <input type="radio" className="accent-brand-700" checked={data.hasil === v} onChange={() => set("hasil", v)} /> {l}
            </label>
          ))}
        </div>
      </div>
      <div>
        <Label required>RCA / akar penyebab</Label>
        <Textarea value={String(data.rca ?? "")} onChange={(e) => set("rca", e.target.value)} />
      </div>
      <div>
        <Label required>Sparepart</Label>
        <Input value={String(data.sparepart ?? "")} onChange={(e) => set("sparepart", e.target.value)} placeholder="mis. 1 port pengisian; 1 baterai (isi '-' bila tidak ada)" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label required>Kategori kerusakan</Label>
          <Select value={String(data.damageCategory ?? "")} onChange={(e) => set("damageCategory", e.target.value)}>
            <option value="">Pilih kategori</option>
            {DAMAGE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
          <p className="mt-1 text-xs text-slate-500">Human Error = faktor user · Device Error = faktor perangkat.</p>
        </div>
        <div>
          <Label required>Status warranty</Label>
          <div className="flex flex-wrap gap-3 pt-1.5 text-sm">
            {(Object.keys(WARRANTY_LABEL) as (keyof typeof WARRANTY_LABEL)[]).map((k) => (
              <label key={k} className="flex items-center gap-1.5">
                <input type="radio" className="accent-brand-700" checked={ws === k} onChange={() => set("warrantyStatus", k)} /> {WARRANTY_LABEL[k]}
              </label>
            ))}
          </div>
          {suggestion && (
            <p className={cn("mt-1 text-xs", ws && ws !== suggestion ? "text-amber-700" : "text-slate-500")}>
              Saran sistem: <b>{WARRANTY_LABEL[suggestion]}</b> (berdasarkan kategori & sisa garansi). Keputusan akhir tetap di vendor.
            </p>
          )}
        </div>
      </div>
      <div className="rounded-md border border-brand-100 bg-brand-50/60 p-4">
        <p className="mb-1 text-sm font-semibold text-slate-900">GPS ke estate</p>
        {existingReplacement ? (
          <p className="text-sm text-slate-700">
            Unit yang dikirim ke estate sudah tercatat: <b>{existingReplacement}</b>. Tidak perlu diisi ulang.
          </p>
        ) : (
          <>
            <p className="mb-3 text-xs text-slate-600">Pilih sesuai flow warranty: GPS Kembali, GPS Beredar, atau Penggantian.</p>
            <div className="space-y-2">
              {OUTCOMES.map((o) => {
                const disabled = o.value === "KEMBALI" && data.hasil === "TIDAK_DAPAT";
                return (
                  <label
                    key={o.value}
                    className={cn(
                      "flex cursor-pointer gap-2.5 rounded-md border bg-white p-3 text-sm",
                      outcome === o.value ? "border-brand-600 ring-1 ring-brand-600" : "border-slate-200",
                      disabled && "cursor-not-allowed opacity-50",
                    )}
                  >
                    <input type="radio" className="mt-0.5 accent-brand-700" disabled={disabled} checked={outcome === o.value} onChange={() => set("outcome", o.value)} />
                    <span>
                      <span className="font-medium text-slate-900">{o.label}</span>
                      <span className="block text-xs text-slate-500">{o.hint}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {(outcome === "BEREDAR" || outcome === "BARU") && (
              <div className="mt-3">
                <Label required>{outcome === "BEREDAR" ? "IMEI unit dari stok region" : "IMEI unit baru"}</Label>
                <Input inputMode="numeric" maxLength={15} value={String(data.replacementImei ?? "")} onChange={(e) => set("replacementImei", e.target.value)} placeholder="15 digit IMEI unit yang dikirim" />
                <p className="mt-1 text-xs text-slate-500">
                  {outcome === "BEREDAR"
                    ? "Unit harus berasal dari stok region yang sama. Garansinya tetap mengikuti unit tersebut. No. aset pindah ke unit ini."
                    : "IMEI belum boleh terdaftar. Garansi baru 1 tahun sejak hari ini. No. aset pindah ke unit ini."}
                  {" "}Unit ikut QC OPTR → ROSIT → Asisten, lalu menjadi milik estate.
                </p>
              </div>
            )}
          </>
        )}
      </div>
      {ws && ws !== "COVER" && (
        <div>
          <Label required>Biaya perbaikan / penggantian (Rp)</Label>
          <Input type="number" min={0} value={String(data.repairCost ?? "")} onChange={(e) => set("repairCost", e.target.value)} />
          <p className="mt-1 text-xs text-slate-500">{costNote}</p>
        </div>
      )}
    </div>
  );
}
