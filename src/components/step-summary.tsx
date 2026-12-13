import type { CaseDetail } from "@/lib/case-service";
import { toneOf, CHECKLISTS, DAMAGE_CATEGORIES, OUTCOME_LABEL, WARRANTY_LABEL, type ChecklistValue } from "@/lib/checklists";
import { fmtDateTime, fmtRupiah } from "@/lib/format";
import { FILE_FIELDS, pathList, type FileField } from "@/lib/stage-forms";
import { STAGE_LABEL, TRANSITIONS, type Action, type Stage } from "@/lib/workflow";
import { roleLabel } from "@/lib/roles";
import { Badge } from "./ui";

type Step = CaseDetail["steps"][number];

const DATA_LABEL: Record<string, string> = {
  pemanen: "Pemanen",
  damageType: "Jenis kerusakan",
  chronology: "Kronologi",
  hasil: "Hasil perbaikan",
  rca: "RCA / akar penyebab",
  sparepart: "Sparepart",
  damageCategory: "Kategori kerusakan",
  warrantyStatus: "Status warranty",
  outcome: "Hasil ke estate",
  repairCost: "Biaya",
  replacementImei: "IMEI unit ke estate",
  receivedBy: "Diterima oleh",
  receivedAt: "Waktu penerimaan",
};

function formatValue(key: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (key === "hasil") return v === "DAPAT" ? "Dapat diperbaiki" : "Tidak dapat diperbaiki";
  if (key === "damageCategory") return DAMAGE_CATEGORIES.find((c) => c.value === v)?.label ?? String(v);
  if (key === "warrantyStatus") return WARRANTY_LABEL[v as keyof typeof WARRANTY_LABEL] ?? String(v);
  if (key === "repairCost") return fmtRupiah(Number(v));
  if (key === "outcome") return OUTCOME_LABEL[v as keyof typeof OUTCOME_LABEL] ?? String(v);
  if (key === "receivedAt") return fmtDateTime(String(v));
  return String(v);
}

export function StepSummary({ step, fileUrls, compact }: { step: Step; fileUrls: Record<string, string>; compact?: boolean }) {
  const stage = step.stage as Stage;
  const checklist = (step.checklist ?? {}) as ChecklistValue;
  const data = (step.data ?? {}) as Record<string, unknown>;
  const actionLabel = TRANSITIONS[stage]?.[step.action as Action]?.label ?? step.action;
  const items = CHECKLISTS[stage] ?? [];
  const category = (path: string) => (Object.keys(FILE_FIELDS) as FileField[]).find((k) => pathList(data[k]).includes(path));
  const fileName = (a: { path: string; name: string }) => {
    const k = category(a.path);
    return k ? `${FILE_FIELDS[k]}: ${a.name}` : a.name;
  };

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-slate-900">{STAGE_LABEL[stage]}</p>
        <p className="text-xs text-slate-500">
          {step.actor.name} ({roleLabel(step.actor.role, step.actor.jabatan)}) · {fmtDateTime(step.submittedAt)} · <span className="font-medium text-slate-700">{actionLabel}</span>
        </p>
      </div>
      {items.length > 0 && (
        <ul className={compact ? "space-y-1" : "divide-y divide-slate-100 rounded-md border border-slate-200"}>
          {items.map((i) => {
            const v = checklist[i.key];
            return (
              <li key={i.key} className={compact ? "flex justify-between gap-2" : "flex justify-between gap-2 px-3 py-2"}>
                <span className="text-slate-700">{i.label}</span>
                {v?.checked ? <Badge tone={toneOf(stage, i.key, v.result)}>{v.result}</Badge> : <Badge tone="info">Tidak dicek</Badge>}
              </li>
            );
          })}
        </ul>
      )}
      {Object.entries(data)
        .filter(([k, v]) => DATA_LABEL[k] && formatValue(k, v))
        .map(([k, v]) => (
          <p key={k}>
            <span className="text-slate-500">{DATA_LABEL[k]}: </span>
            <span className="text-slate-900">{formatValue(k, v)}</span>
          </p>
        ))}
      {step.notes && (
        <p>
          <span className="text-slate-500">Catatan: </span>
          <span className="text-slate-900">{step.notes}</span>
        </p>
      )}
      {step.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {step.attachments.map((a) =>
            a.mime.startsWith("image/") && fileUrls[a.path] ? (
              <a key={a.id} href={fileUrls[a.path]} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrls[a.path]} alt={fileName(a)} className="h-20 w-20 rounded border border-slate-200 object-cover" />
                {category(a.path) && <span className="mt-1 block text-center text-xs text-slate-500">{FILE_FIELDS[category(a.path)!]}</span>}
              </a>
            ) : (
              <a key={a.id} href={fileUrls[a.path] ?? "#"} target="_blank" rel="noreferrer" className="rounded border border-slate-200 px-2 py-1 text-xs text-brand-700 hover:underline">
                {fileName(a)}
              </a>
            ),
          )}
        </div>
      )}
    </div>
  );
}
