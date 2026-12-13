import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { roleLabel } from "@/lib/roles";
import { getCaseForUser } from "@/lib/case-service";
import { CHECKLISTS } from "@/lib/checklists";
import { STAGE_LABEL, STAGE_OWNER, actionsFor, type Stage } from "@/lib/workflow";
import { stepPayload, type StepPayload } from "@/lib/stage-forms";
import { createViewUrls } from "@/lib/storage";
import { prisma } from "@/lib/db";
import { PageHeader, Card, CardHeader, buttonClass } from "@/components/ui";
import { StageForm } from "@/components/stage-form";
import { StepSummary } from "@/components/step-summary";
import { DeviceCard, WarrantyCard } from "@/components/case-aside";
import { CaseBackupPanel } from "@/components/case-backup-panel";

/** Tahap sebelumnya yang relevan ditampilkan sebagai ringkasan di panel samping. */
const CONTEXT_STAGES: Partial<Record<Stage, Stage[]>> = {
  VERIFIKASI_ROSIT: ["PENGECEKAN_AWAL"],
  PEMERIKSAAN_OPTR: ["VERIFIKASI_ROSIT"],
  PERBAIKAN_VENDOR: ["PEMERIKSAAN_OPTR"],
  QC_OPTR: ["PERBAIKAN_VENDOR"],
  ROSIT_PASCA_QC: ["QC_OPTR"],
  PENERIMAAN: ["ROSIT_PASCA_QC", "VERIFIKASI_ROSIT"],
};

export default async function TahapPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const c = await getCaseForUser(user, id);
  if (!c) notFound();
  const stage = c.stage as Stage;
  if (STAGE_OWNER[stage] !== user.role) redirect(`/kasus/${c.id}`);

  const parsed = stepPayload.safeParse(c.draftData);
  const draft: StepPayload | null = c.draftData && parsed.success ? parsed.data : null;

  const ctxStage = (CONTEXT_STAGES[stage] ?? []).map((s) => [...c.steps].reverse().find((st) => st.stage === s)).find(Boolean);
  const fileUrls = await createViewUrls(ctxStage?.attachments.map((a) => a.path) ?? []).catch(() => ({}));
  const showWarranty = ["PEMERIKSAAN_OPTR", "PERBAIKAN_VENDOR", "QC_OPTR"].includes(stage);
  const activeDevice = c.replacementDevice ?? c.device;
  const backupUnits =
    stage === "PENGECEKAN_AWAL" && !c.swapDeviceId
      ? (await prisma.device.findMany({
          where: { kind: "BACKUP", status: "BACKUP", backupEstateId: c.estateId, loans: { none: { returnedAt: null } } },
          select: { id: true, imei: true, backupCode: true },
          orderBy: { backupCode: "asc" },
        })).map((u) => ({ id: u.id, imei: u.imei, code: u.backupCode ?? u.imei }))
      : [];

  return (
    <>
      <PageHeader
        title={STAGE_LABEL[stage]}
        subtitle={`Pemilik tahap: ${roleLabel(user.role, user.jabatan)} · ${c.number}`}
        right={<Link href={`/kasus/${c.id}`} className={buttonClass("secondary", "no-print")}>Lihat detail kasus</Link>}
      />
      <p className="mb-4 text-sm font-medium text-slate-700">
        {c.number} · {c.estate.code} · IMEI {c.device.imei}
        {c.replacementDevice && <span className="text-brand-700"> · Unit pengganti {c.replacementDevice.imei}</span>}
      </p>
      {stage === "PENGECEKAN_AWAL" && (
        <div className="mb-5 rounded-lg border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-900">
          Draft {c.number} · Lakukan pengecekan. Bila gangguan belum selesai, lanjutkan ke Berita Acara.
        </div>
      )}
      <StageForm
        caseId={c.id}
        caseNumber={c.number}
        stage={stage}
        items={CHECKLISTS[stage] ?? []}
        actions={actionsFor(stage, !!c.swapDeviceId).map(({ action, transition }) => ({ action, label: transition.label, tone: transition.tone }))}
        draft={draft}
        userName={user.name}
        replacementImei={c.replacementDevice?.imei ?? null}
        backupUnits={backupUnits}
        device={{
          imei: c.device.imei,
          assetNo: c.device.assetNo,
          estate: c.estate.code,
          pemanen: c.pemanen,
          warrantyStart: activeDevice.warrantyStart?.toISOString() ?? null,
        }}
        aside={
          <>
            <DeviceCard c={c} />
            <CaseBackupPanel c={c} user={user} />
            {showWarranty && <WarrantyCard c={c} />}
            {ctxStage && (
              <Card>
                <CardHeader title="Ringkasan tahap sebelumnya" />
                <div className="p-5">
                  <StepSummary step={ctxStage} fileUrls={fileUrls} compact />
                </div>
              </Card>
            )}
          </>
        }
      />
    </>
  );
}
