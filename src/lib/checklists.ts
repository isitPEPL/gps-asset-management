/**
 * Item checklist tiap tahap, diambil dari mockup Figma.
 * Opsi pertama = hasil "normal". `tone` menentukan warna badge.
 */
import type { Stage } from "./workflow";

export type Tone = "ok" | "warn" | "bad" | "info";
export type ChecklistOption = { value: string; tone: Tone };
export type ChecklistItem = { key: string; label: string; hint?: string; options: ChecklistOption[] };

const ok = (value: string): ChecklistOption => ({ value, tone: "ok" });
const warn = (value: string): ChecklistOption => ({ value, tone: "warn" });
const bad = (value: string): ChecklistOption => ({ value, tone: "bad" });

export const CHECKLISTS: Partial<Record<Stage, ChecklistItem[]>> = {
  PENGECEKAN_AWAL: [
    { key: "restart", label: "Restart perangkat", options: [ok("Sudah dilakukan"), warn("Belum dilakukan")] },
    { key: "baterai_sinyal", label: "Periksa baterai & sinyal", options: [ok("Baterai baik - sinyal ada"), warn("Baterai lemah"), warn("Tidak ada sinyal")] },
    { key: "sim", label: "Periksa SIM", options: [ok("SIM terpasang"), warn("SIM bermasalah"), bad("SIM tidak ada")] },
    { key: "lampu", label: "Periksa lampu indikator", options: [ok("Menyala"), warn("Berkedip"), bad("Mati")] },
    { key: "tracking", label: "Periksa tracking dashboard", options: [ok("Lokasi terbaru"), warn("Tidak ada lokasi baru")] },
  ],
  VERIFIKASI_ROSIT: [
    { key: "charger", label: "Cek charger", options: [ok("Normal"), bad("Rusak")] },
    { key: "kabel", label: "Cek kabel pengisian", options: [ok("Normal"), bad("Rusak")] },
    { key: "sim_data", label: "Cek SIM dan paket data", options: [ok("Aktif"), warn("Tidak aktif")] },
    { key: "online", label: "Cek status online / offline", options: [ok("Online"), warn("Offline")] },
    { key: "reset", label: "Lakukan reset perangkat", options: [ok("Berhasil"), warn("Tidak berhasil")] },
  ],
  PEMERIKSAAN_OPTR: [
    { key: "modul_gps", label: "Cek modul GPS", options: [ok("Normal"), warn("Tidak ada pembaruan lokasi")] },
    { key: "baterai", label: "Cek baterai", options: [ok("Normal"), warn("Turun saat pengujian beban")] },
    { key: "lampu", label: "Cek lampu indikator", options: [ok("Menyala"), bad("Mati")] },
    { key: "log", label: "Cek log perangkat", options: [ok("Normal"), warn("Gagal koneksi berulang")] },
  ],
  PERBAIKAN_VENDOR: [
    { key: "analisa", label: "Analisa perangkat dan koneksi", options: [ok("Selesai"), warn("Belum")] },
    { key: "firmware", label: "Pemeriksaan / pembaruan firmware", options: [ok("Selesai"), { value: "Tidak perlu", tone: "info" }] },
    { key: "jalur_daya", label: "Perbaikan jalur daya", options: [ok("Selesai"), { value: "Tidak perlu", tone: "info" }] },
    { key: "sparepart", label: "Ganti sparepart", options: [ok("Sparepart diganti"), { value: "Tidak perlu", tone: "info" }] },
  ],
  QC_OPTR: [
    { key: "charging", label: "Uji charging / pengisian", options: [ok("Lolos - stabil"), bad("Gagal")] },
    { key: "sinyal", label: "Uji signal / sinyal GPS", options: [ok("Lolos - lokasi terbaca"), bad("Gagal")] },
    { key: "battery", label: "Battery test / uji baterai", options: [ok("Lolos - daya stabil"), bad("Gagal")] },
    { key: "tracking", label: "Verifikasi tracking dashboard", options: [ok("Lolos - lokasi diperbarui"), bad("Gagal")] },
  ],
  ROSIT_PASCA_QC: [
    { key: "imei", label: "Konfirmasi IMEI sesuai kiriman OPTR", hint: "Cocokkan label unit dengan IMEI pada dokumen pengiriman.", options: [ok("Sesuai"), bad("Tidak sesuai")] },
    { key: "fisik", label: "Periksa fisik dan kelengkapan", hint: "Periksa kondisi unit, charger, kabel dan kelengkapan.", options: [ok("Lengkap"), warn("Tidak lengkap")] },
    { key: "fungsi", label: "Uji fungsi GPS / tracking", hint: "Pastikan unit online dan tracking tampil di dashboard.", options: [ok("Normal"), bad("Gagal")] },
  ],
  PENERIMAAN: [
    { key: "fisik", label: "Cek fisik dan kelengkapan", options: [ok("Baik - lengkap"), warn("Tidak lengkap")] },
    { key: "fungsi", label: "Cek fungsi dan pengisian", options: [ok("Normal"), warn("Bermasalah")] },
    { key: "gps", label: "Cek GPS dan pembacaan lokasi", options: [ok("Normal"), warn("Bermasalah")] },
    { key: "tracking", label: "Cek tracking dashboard", options: [ok("Lokasi diperbarui"), warn("Tidak diperbarui")] },
  ],
};

export type ChecklistValue = Record<string, { checked: boolean; result: string }>;

export function toneOf(stage: Stage, key: string, result: string): Tone {
  const item = CHECKLISTS[stage]?.find((i) => i.key === key);
  return item?.options.find((o) => o.value === result)?.tone ?? "info";
}

export const DAMAGE_TYPES = [
  "GPS tidak mengirim lokasi",
  "Baterai cepat habis",
  "Tidak menyala",
  "Sinyal terputus",
  "Port pengisian rusak",
  "Lampu mati",
  "Lainnya",
];

export const DAMAGE_CATEGORIES = [
  { value: "HUMAN_ERROR", label: "Human Error" },
  { value: "DEVICE_ERROR", label: "Device Error" },
  { value: "LAINNYA", label: "Lainnya" },
];

export const WARRANTY_LABEL = { COVER: "Warranty", VOID: "Void", NO_WARRANTY: "No Warranty" } as const;

/** Hasil perbaikan vendor (foto flow warranty). */
export const OUTCOME_LABEL = {
  KEMBALI: "GPS Kembali · unit sama",
  BEREDAR: "GPS Beredar · unit stok region",
  BARU: "Penggantian · unit baru",
} as const;
