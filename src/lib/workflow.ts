/**
 * State machine alur kasus GPS. Satu-satunya sumber kebenaran tentang
 * tahap mana dipegang role apa, dan aksi apa memindahkan kasus ke tahap mana.
 *
 *  PENGECEKAN_AWAL ──RESOLVE_AT_ESTATE──▶ SELESAI_DI_ESTATE
 *        │ SEND_TO_ROSIT
 *        ▼
 *  VERIFIKASI_ROSIT ──SEND_TO_KEBUN──▶ PENERIMAAN ──CLOSE──▶ SELESAI
 *        │ SEND_TO_OPTR        ▲                ▲
 *        ▼                     │ RETURN_TO_ROSIT│
 *  PEMERIKSAAN_OPTR ───────────┘                │
 *        │ SEND_TO_VENDOR                       │
 *        ▼                                      │
 *  PERBAIKAN_VENDOR ◀──QC_FAIL── QC_OPTR        │
 *        │ SEND_TO_OPTR            │ QC_PASS    │
 *        └────────────▶ QC_OPTR    ▼            │
 *                       ROSIT_PASCA_QC ──PASS───┘
 *                              │ FAIL → QC_OPTR
 */
import type { Role } from "./roles";

export const STAGES = [
  "PENGECEKAN_AWAL",
  "VERIFIKASI_ROSIT",
  "PEMERIKSAAN_OPTR",
  "PERBAIKAN_VENDOR",
  "QC_OPTR",
  "ROSIT_PASCA_QC",
  "PENERIMAAN",
  "SELESAI",
  "SELESAI_DI_ESTATE",
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  PENGECEKAN_AWAL: "Pengecekan Awal",
  VERIFIKASI_ROSIT: "Verifikasi ROSIT",
  PEMERIKSAAN_OPTR: "Pemeriksaan OPTR",
  PERBAIKAN_VENDOR: "Perbaikan Vendor",
  QC_OPTR: "QC OPTR",
  ROSIT_PASCA_QC: "ROSIT Pasca-QC",
  PENERIMAAN: "Penerimaan & Close",
  SELESAI: "Selesai",
  SELESAI_DI_ESTATE: "Selesai di Estate",
};

/** Role pemegang tiap tahap aktif. Tahap final tidak dipegang siapa pun. */
export const STAGE_OWNER: Record<Stage, Role | null> = {
  PENGECEKAN_AWAL: "ASISTEN_KEBUN",
  VERIFIKASI_ROSIT: "ROSIT",
  PEMERIKSAAN_OPTR: "OPTR",
  PERBAIKAN_VENDOR: "VENDOR",
  QC_OPTR: "OPTR",
  ROSIT_PASCA_QC: "ROSIT",
  PENERIMAAN: "ASISTEN_KEBUN",
  SELESAI: null,
  SELESAI_DI_ESTATE: null,
};

/** Urutan timeline "jalur normal" untuk ditampilkan di Detail Laporan. */
export const HAPPY_PATH: Stage[] = [
  "PENGECEKAN_AWAL",
  "VERIFIKASI_ROSIT",
  "PEMERIKSAAN_OPTR",
  "PERBAIKAN_VENDOR",
  "QC_OPTR",
  "ROSIT_PASCA_QC",
  "PENERIMAAN",
];

export type Action =
  | "RESOLVE_AT_ESTATE"
  | "SEND_TO_ROSIT"
  | "SEND_TO_KEBUN"
  | "SEND_TO_OPTR"
  | "RETURN_TO_ROSIT"
  | "SEND_TO_VENDOR"
  | "QC_FAIL"
  | "QC_PASS"
  | "POSTQC_PASS"
  | "POSTQC_FAIL"
  | "CLOSE"
  /** Pemanen sudah memakai backup estate (swap): unit hasil perbaikan masuk stok backup ROSIT (Q67). */
  | "TO_STOCK";

type Transition = { to: Stage; label: string; tone: "primary" | "secondary" | "danger" };

export const TRANSITIONS: Partial<Record<Stage, Partial<Record<Action, Transition>>>> = {
  PENGECEKAN_AWAL: {
    RESOLVE_AT_ESTATE: { to: "SELESAI_DI_ESTATE", label: "Masalah teratasi", tone: "secondary" },
    SEND_TO_ROSIT: { to: "VERIFIKASI_ROSIT", label: "Kirim ke ROSIT", tone: "primary" },
  },
  VERIFIKASI_ROSIT: {
    SEND_TO_KEBUN: { to: "PENERIMAAN", label: "Kirim ke kebun", tone: "secondary" },
    TO_STOCK: { to: "SELESAI", label: "Selesai → Masuk stok backup ROSIT", tone: "secondary" },
    SEND_TO_OPTR: { to: "PEMERIKSAAN_OPTR", label: "Kirim ke OPTR", tone: "primary" },
  },
  PEMERIKSAAN_OPTR: {
    RETURN_TO_ROSIT: { to: "VERIFIKASI_ROSIT", label: "Balikkan ke ROSIT", tone: "secondary" },
    SEND_TO_VENDOR: { to: "PERBAIKAN_VENDOR", label: "Kirim ke VENDOR", tone: "primary" },
  },
  PERBAIKAN_VENDOR: {
    SEND_TO_OPTR: { to: "QC_OPTR", label: "Kirim laporan & unit ke OPTR", tone: "primary" },
  },
  QC_OPTR: {
    QC_FAIL: { to: "PERBAIKAN_VENDOR", label: "Tidak Lolos → Return vendor", tone: "danger" },
    QC_PASS: { to: "ROSIT_PASCA_QC", label: "Lolos → Update & kirim ke ROSIT", tone: "primary" },
  },
  ROSIT_PASCA_QC: {
    POSTQC_PASS: { to: "PENERIMAAN", label: "Lolos → Kirim ke Asisten Kebun", tone: "primary" },
    TO_STOCK: { to: "SELESAI", label: "Lolos → Masuk stok backup ROSIT", tone: "primary" },
    POSTQC_FAIL: { to: "QC_OPTR", label: "Tidak Lolos → Kembalikan ke OPTR", tone: "danger" },
  },
  PENERIMAAN: {
    CLOSE: { to: "SELESAI", label: "Close kasus", tone: "primary" },
  },
};

export function isFinal(stage: Stage): boolean {
  return STAGE_OWNER[stage] === null;
}

/** Aksi yang hanya/tidak berlaku bila pemanen sudah memakai backup estate (swap). */
const SWAP_ONLY: Action[] = ["TO_STOCK"];
const NO_SWAP_ONLY: Action[] = ["SEND_TO_KEBUN", "POSTQC_PASS"];

export function actionAllowed(action: Action, swapped: boolean): boolean {
  return swapped ? !NO_SWAP_ONLY.includes(action) : !SWAP_ONLY.includes(action);
}

export function actionsFor(stage: Stage, swapped = false): { action: Action; transition: Transition }[] {
  const t = TRANSITIONS[stage] ?? {};
  return (Object.entries(t) as [Action, Transition][])
    .filter(([action]) => actionAllowed(action, swapped))
    .map(([action, transition]) => ({ action, transition }));
}

export class WorkflowError extends Error {}

/** Validasi transisi; melempar WorkflowError bila tidak sah. */
export function nextStage(stage: Stage, action: Action, role: Role): Stage {
  if (STAGE_OWNER[stage] !== role) {
    throw new WorkflowError(`Tahap ${STAGE_LABEL[stage]} bukan milik role ini.`);
  }
  const t = TRANSITIONS[stage]?.[action];
  if (!t) throw new WorkflowError(`Aksi ${action} tidak tersedia di tahap ${STAGE_LABEL[stage]}.`);
  return t.to;
}
