import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getCaseForUser } from "@/lib/case-service";
import { createViewUrls } from "@/lib/storage";
import { HAPPY_PATH, STAGE_LABEL, STAGE_OWNER, isFinal, type Stage } from "@/lib/workflow";
import { ROLE_LABEL, roleLabel } from "@/lib/roles";
import { WARRANTY_LABEL, DAMAGE_CATEGORIES, OUTCOME_LABEL } from "@/lib/checklists";
import { fmtDate, fmtDateTime, fmtRupiah } from "@/lib/format";
import { Badge, Card, CardHeader, PageHeader, buttonClass } from "@/components/ui";
import { StageBadge } from "@/components/case-table";
import { StepSummary } from "@/components/step-summary";
import { PrintButton } from "@/components/print-button";
import { CaseBackupPanel } from "@/components/case-backup-panel";

export default async function DetailKasusPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const c = await getCaseForUser(user, id);
  if (!c) notFound();

  const stage = c.stage as Stage;
  const owner = STAGE_OWNER[stage];
  const isMine = owner === user.role;
  const fileUrls = await createViewUrls(c.attachments.map((a) => a.path)).catch(() => ({}));
  const doneStages = new Set(c.steps.map((s) => s.stage));
  const timeline: Stage[] = stage === "SELESAI_DI_ESTATE" ? ["PENGECEKAN_AWAL"] : HAPPY_PATH;
  const lastStepAt = (s: Stage) => [...c.steps].reverse().find((st) => st.stage === s);

  return (
    <>
      <PageHeader
        title="Detail Kasus"
        subtitle="Pantau kepemilikan, dokumen dan perpindahan proses pada satu kasus."
        right={<PrintButton />}
      />
      <p className="mb-4 text-sm font-medium text-slate-700">
        {c.number} · {c.estate.code} · IMEI {c.device.imei}
      </p>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Informasi kasus" right={<span className="flex gap-2">{c.isImported && <Badge tone="info">Data impor</Badge>}<StageBadge stage={stage} isDraft={c.isDraft} /></span>} />
            <div className="grid gap-x-6 gap-y-1.5 p-5 text-sm sm:grid-cols-2">
              <Info k="Nomor kasus" v={c.number} />
              <Info k="IMEI utama" v={c.device.imei} />
              {c.replacementDevice && <Info k="IMEI pengganti" v={c.replacementDevice.imei} />}
              <Info k="No. aset" v={(c.replacementDevice ?? c.device).assetNo ?? "-"} />
              <Info k="Estate / Region" v={`${c.estate.code} · ${c.region.code}`} />
              <Info k="Pelapor" v={c.reporter.name} />
              <Info k="Pemanen" v={c.pemanen ?? "-"} />
              <Info k="Divisi" v={(c.replacementDevice ?? c.device).division ?? "-"} />
              <Info k="Kerusakan" v={c.damageType ?? "-"} />
              {c.isImported && c.chronology && <p className="col-span-full mt-1 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">{c.chronology}</p>}
              <Info k="Dilaporkan" v={fmtDateTime(c.reportedAt)} />
              <Info k="Vendor" v={`${c.device.vendor?.name ?? "-"} · Instalasi ${fmtDate(c.device.installDate)}`} />
              {c.closedAt && <Info k="Ditutup" v={fmtDateTime(c.closedAt)} />}
              <div className="col-span-full mt-2 flex flex-wrap gap-2">
                {c.damageCategory && <Badge tone="warn">{DAMAGE_CATEGORIES.find((d) => d.value === c.damageCategory)?.label}</Badge>}
                {c.warrantyStatus && <Badge tone={c.warrantyStatus === "COVER" ? "ok" : "warn"}>{WARRANTY_LABEL[c.warrantyStatus]}</Badge>}
                {c.outcome && <Badge tone="blue">{OUTCOME_LABEL[c.outcome]}</Badge>}
                {c.repairCost !== null && <Badge tone="bad">Biaya {fmtRupiah(c.repairCost)}</Badge>}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Timeline progres laporan" subtitle="Alur: Asisten Kebun → ROSIT → OPTR → Vendor → QC OPTR → ROSIT → Asisten Kebun" />
            <ol className="divide-y divide-slate-100">
              {timeline.map((s) => {
                const current = s === stage;
                // Tahap sebelum tahap aktif dianggap sudah dilewati (juga untuk kasus hasil impor tanpa isian).
                const done = !current && (doneStages.has(s) || isFinal(stage) || timeline.indexOf(s) < timeline.indexOf(stage));
                const step = lastStepAt(s);
                const role = STAGE_OWNER[s];
                return (
                  <li key={s} className={`flex items-center gap-3 px-5 py-2.5 text-sm ${current ? "bg-brand-50/70" : ""}`}>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${done ? "bg-green-600" : current ? "bg-brand-600" : "bg-slate-300"}`} />
                    <span className="w-28 shrink-0 text-xs text-slate-500">{step ? fmtDate(step.submittedAt) : "—"}</span>
                    <span className="w-28 shrink-0 font-medium text-slate-800">{role ? ROLE_LABEL[role] : ""}</span>
                    <span className="flex-1 text-slate-700">{STAGE_LABEL[s]}</span>
                    {done ? <Badge tone="ok">Selesai</Badge> : current ? <Badge tone="blue">Berjalan</Badge> : <Badge tone="info">Belum dijalankan</Badge>}
                  </li>
                );
              })}
              {isFinal(stage) && (
                <li className="flex items-center gap-3 bg-green-50 px-5 py-2.5 text-sm font-medium text-green-800">
                  Kasus {STAGE_LABEL[stage].toLowerCase()} · {fmtDateTime(c.closedAt)}
                </li>
              )}
            </ol>
          </Card>

          {c.steps.length > 0 && (
            <Card>
              <CardHeader title="Hasil pemeriksaan per tahap" subtitle="Isian yang sudah dikirim dan dikunci." />
              <div className="divide-y divide-slate-100">
                {c.steps.map((s) => (
                  <div key={s.id} className="p-5">
                    <StepSummary step={s} fileUrls={fileUrls} />
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Log aktivitas" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
                    <th className="px-4 py-2">Waktu</th>
                    <th className="px-4 py-2">Pelaksana</th>
                    <th className="px-4 py-2">Aktivitas / hasil</th>
                  </tr>
                </thead>
                <tbody>
                  {c.logs.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100 last:border-0 align-top">
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">{fmtDateTime(l.createdAt)}</td>
                      <td className="px-4 py-2.5 text-slate-800">
                        {roleLabel(l.role, l.actor.jabatan)}
                        <span className="block text-xs text-slate-500">{l.actor.name}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{l.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="no-print">
            <CardHeader title="Tindakan peran aktif" />
            <div className="space-y-3 p-5 text-sm">
              {owner ? (
                <>
                  <Badge tone="blue">Pemilik tahap: {ROLE_LABEL[owner]}</Badge>
                  <p className="text-slate-700">Tahap saat ini: <b>{STAGE_LABEL[stage]}</b>{c.isDraft && stage === "PENGECEKAN_AWAL" ? " (draft)" : ""}.</p>
                  {isMine ? (
                    <Link href={`/kasus/${c.id}/tahap`} className={buttonClass("primary", "w-full")}>
                      Lanjutkan {STAGE_LABEL[stage].toLowerCase()}
                    </Link>
                  ) : (
                    <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      Sedang di tahap {STAGE_LABEL[stage]}. Anda hanya dapat melihat; tindakan dilakukan oleh {ROLE_LABEL[owner]}.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-slate-700">Kasus sudah ditutup. Tidak ada tindakan lanjutan.</p>
              )}
              <Link href="/kasus" className={buttonClass("secondary", "w-full")}>Kembali ke daftar kasus</Link>
            </div>
          </Card>

          <CaseBackupPanel c={c} user={user} />

          <Card>
            <CardHeader title="Hak tindakan per peran" />
            <ul className="space-y-2 p-5 text-xs text-slate-600">
              <li><b className="text-slate-800">Asisten Kebun</b> — Lapor, terima & tutup</li>
              <li><b className="text-slate-800">ROSIT / REGMIS</b> — Verifikasi & alokasi backup</li>
              <li><b className="text-slate-800">OPTR</b> — Periksa, QC & database</li>
              <li><b className="text-slate-800">Vendor</b> — Perbaiki & kirim laporan</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <p>
      <span className="text-slate-500">{k}: </span>
      <span className="text-slate-900">{v}</span>
    </p>
  );
}
