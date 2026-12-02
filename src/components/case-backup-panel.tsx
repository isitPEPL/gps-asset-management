import Link from "next/link";
import type { CaseDetail } from "@/lib/case-service";
import type { CurrentUser } from "@/lib/session";
import { NEEDS_BACKUP_STAGES } from "@/lib/device-service";
import { fmtDate } from "@/lib/format";
import { Badge, Card, CardHeader } from "./ui";
import { SendBackupButton } from "./send-backup-button";

/** Panel backup di halaman kasus: ROSIT/OPTR bisa langsung mengirim backup milik estate kasus. */
export function CaseBackupPanel({ c, user }: { c: CaseDetail; user: CurrentUser }) {
  const loan = c.backupLoans[0];
  const needs = (NEEDS_BACKUP_STAGES as readonly string[]).includes(c.stage);
  const canAct = user.role === "ROSIT" || user.role === "OPTR";
  if (!loan && !needs) return null;
  return (
    <Card className="no-print">
      <CardHeader title="GPS backup untuk estate" subtitle={`Stok milik ${c.estate.code}, dipegang ROSIT`} />
      <div className="space-y-3 p-5 text-sm">
        {loan ? (
          <>
            <Badge tone="ok">Backup sudah dikirim</Badge>
            <p className="text-slate-700">
              <b>{loan.device.backupCode ?? loan.device.imei}</b> · IMEI {loan.device.imei}
              <span className="block text-xs text-slate-500">Dikirim {fmtDate(loan.sentAt)}{loan.reference && ` · ${loan.reference}`}. Kembali ke stok saat kasus ditutup.</span>
            </p>
          </>
        ) : (
          <>
            <Badge tone="warn">Estate belum menerima backup</Badge>
            <p className="text-xs text-slate-600">GPS pemanen sedang rusak. Kirim unit backup milik {c.estate.code} supaya pemanen tetap bisa bekerja.</p>
            {canAct ? (
              <SendBackupButton caseId={c.id} caseNumber={c.number} estateId={c.estateId} estateCode={c.estate.code} label="Kirim GPS backup" className="w-full" />
            ) : (
              <p className="text-xs text-slate-500">Menunggu ROSIT mengirim backup.</p>
            )}
            <Link href={`/stok-backup?estate=${c.estate.code}`} className="block text-xs text-brand-700 hover:underline">Lihat stok {c.estate.code} →</Link>
          </>
        )}
      </div>
    </Card>
  );
}
