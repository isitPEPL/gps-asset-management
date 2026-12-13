/**
 * Validasi isian tiap tahap (dipakai di server saat submit).
 * Struktur payload sama untuk semua tahap: checklist + notes + data (field khusus tahap) + attachments.
 */
import { z } from "zod";
import { CHECKLISTS } from "./checklists";
import type { Action, Stage } from "./workflow";

export const attachmentInput = z.object({
  path: z.string().min(1).max(300),
  name: z.string().min(1).max(200),
  mime: z.string().min(1).max(100),
  size: z.number().int().nonnegative(),
});
export type AttachmentInput = z.infer<typeof attachmentInput>;

// Batas ukuran mencegah payload raksasa dikirim ke server.
const shortKey = z.string().max(50);
export const stepPayload = z.object({
  checklist: z.record(shortKey, z.object({ checked: z.boolean(), result: z.string().max(100) })).default({}),
  notes: z.string().trim().max(5000).default(""),
  data: z.record(shortKey, z.union([z.string().max(5000), z.number(), z.boolean(), z.null()])).default({}),
  attachments: z.array(attachmentInput).max(20).default([]),
});
export type StepPayload = z.infer<typeof stepPayload>;

const req = (v: unknown) => typeof v === "string" && v.trim().length > 0;

/** Format file Berita Acara bertanda tangan manager kebun: PDF atau Word. */
export const DOC_MIME = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

/** Kategori lampiran dicatat di data tahap sebagai daftar path (satu per baris). */
// gpsProofPaths & receiptPaths hanya untuk menampilkan data lama (sebelum keduanya digabung).
export const FILE_FIELDS = { baPath: "Berita Acara", rositProofPaths: "Bukti GPS & Surat Terima", gpsProofPaths: "Bukti GPS", receiptPaths: "Surat terima" } as const;
export type FileField = keyof typeof FILE_FIELDS;
export const pathList = (v: unknown): string[] => (typeof v === "string" && v ? v.split("\n") : []);

const filesIn = (p: StepPayload, field: FileField) => p.attachments.filter((a) => pathList(p.data[field]).includes(a.path));

/** Mengembalikan daftar pesan error (kosong = valid). */
export function validateStep(stage: Stage, action: Action, p: StepPayload, ctx: { existingPhotos: number; hasReplacement: boolean }): string[] {
  const errors: string[] = [];
  const items = CHECKLISTS[stage] ?? [];
  const photos = ctx.existingPhotos + p.attachments.length;

  const checklistComplete = items.every((i) => p.checklist[i.key]?.checked && req(p.checklist[i.key]?.result));
  const requireChecklist = () => {
    if (!checklistComplete) errors.push("Lengkapi semua item checklist.");
  };

  switch (stage) {
    case "PENGECEKAN_AWAL":
      if (action === "SEND_TO_ROSIT") {
        if (!req(p.data.pemanen)) errors.push("Pemanen wajib diisi.");
        if (!req(p.data.damageType)) errors.push("Jenis kerusakan wajib diisi.");
        if (!req(p.data.chronology)) errors.push("Kronologi wajib diisi.");
        if (!filesIn(p, "baPath").some((a) => DOC_MIME.includes(a.mime))) errors.push("Upload file Berita Acara yang sudah ditandatangani manager kebun (PDF / Word).");
      }
      break;
    case "VERIFIKASI_ROSIT":
      requireChecklist();
      if (action === "SEND_TO_OPTR") {
        if (!filesIn(p, "rositProofPaths").length) errors.push("Upload bukti GPS dan surat terima.");
      }
      break;
    case "PEMERIKSAAN_OPTR":
      requireChecklist();
      if (!req(p.notes)) errors.push("Temuan teknis wajib diisi.");
      break;
    case "PERBAIKAN_VENDOR": {
      requireChecklist();
      if (!req(p.data.rca)) errors.push("RCA / akar penyebab wajib diisi.");
      if (!req(p.data.sparepart)) errors.push("Sparepart wajib diisi (isi '-' bila tidak ada).");
      if (!req(p.data.damageCategory)) errors.push("Kategori kerusakan wajib dipilih.");
      if (!["COVER", "VOID", "NO_WARRANTY"].includes(String(p.data.warrantyStatus))) errors.push("Status warranty wajib dipilih.");
      if (p.data.warrantyStatus && p.data.warrantyStatus !== "COVER") {
        const cost = Number(p.data.repairCost);
        if (!Number.isFinite(cost) || cost < 0) errors.push("Biaya perbaikan/penggantian wajib diisi untuk Void / No Warranty.");
      }
      // Hasil perbaikan (foto flow warranty): KEMBALI / BEREDAR / BARU. Terkunci bila unit pengganti sudah tercatat.
      if (!ctx.hasReplacement) {
        const outcome = String(p.data.outcome ?? "");
        if (!["KEMBALI", "BEREDAR", "BARU"].includes(outcome)) errors.push("Pilih hasil perbaikan: unit sama kembali, unit dari stok region, atau unit baru.");
        if (outcome === "BEREDAR" || outcome === "BARU") {
          if (!req(p.data.replacementImei)) errors.push("IMEI unit yang dikirim ke estate wajib diisi.");
          else if (!/^\d{15}$/.test(String(p.data.replacementImei).trim())) errors.push("IMEI harus 15 digit.");
        }
      }
      break;
    }
    case "QC_OPTR":
      if (action === "QC_PASS") requireChecklist();
      if (!req(p.notes)) errors.push("Catatan QC wajib diisi.");
      break;
    case "ROSIT_PASCA_QC":
      if (action === "POSTQC_PASS" || action === "TO_STOCK") requireChecklist();
      if (!req(p.notes)) errors.push("Catatan pemeriksaan wajib diisi.");
      if (photos < 1) errors.push("Lampirkan minimal 1 foto / bukti pemeriksaan.");
      break;
    case "PENERIMAAN":
      requireChecklist();
      if (!req(p.data.receivedBy)) errors.push("Nama penerima wajib diisi.");
      if (!req(p.data.receivedAt)) errors.push("Waktu penerimaan wajib diisi.");
      break;
  }
  return errors;
}
