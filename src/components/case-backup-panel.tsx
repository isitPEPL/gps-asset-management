import Link from "next/link";
import type { CaseDetail } from "@/lib/case-service";
import type { CurrentUser } from "@/lib/session";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { Badge, Card, CardHeader } from "./ui";
import { RefillBackupButton, SwapBackupButton } from "./backup-buttons";

/** Panel backup di halaman kasus (flow stok senior): ganti dengan backup estate, atau ROSIT isi ulang backup estate. */
export async function CaseBackupPanel({ c, user }: { c: CaseDetail; user: CurrentUser }) {
  const loan = c.backupLoans[0];
  const open = !["SELESAI", "SELESAI_DI_ESTATE"].includes(c.stage);
  const reported = !c.isDraft;
  if (!c.swapDevice && !loan && !(open && reported)) return null;

  const units =
    !c.swapDevice && !loan && open
      ? await prisma.device.findMany({
          where: { kind: "BACKUP", status: "BACKUP", backupEstateId: c.estateId, loans: { none: { returnedAt: null } } },
          select: { id: true, imei: true, backupCode: true },
          orderBy: { backupCode: "asc" },
        })
      : [];

  return (
    <Card className="no-print">
      <CardHeader title="GPS backup estate" subtitle={`Backup ${c.estate.code} dipegang Asisten; ROSIT mengisi ulang`} />
      <div className="space-y-3 p-5 text-sm">
        {c.swapDevice ? (
          <>
            <Badge tone="ok">Sudah diganti backup estate</Badge>
            <p className="text-slate-700">
              Pemanen memakai IMEI <b>{c.swapDevice.imei}</b>
              <span className="block text-xs text-slate-500">GPS rusak ({c.device.imei}) tidak kembali ke pemanen; setelah selesai diproses masuk stok backup ROSIT.</span>
            </p>
          </>
        ) : loan ? (
          <>
            <Badge tone="ok">Backup sudah dikirim</Badge>
            <p className="text-slate-700">
              <b>{loan.device.backupCode ?? loan.device.imei}</b> · IMEI {loan.device.imei}
              <span className="block text-xs text-slate-500">Dikirim {fmtDate(loan.sentAt)}{loan.reference && ` · ${loan.reference}`} (pinjaman model lama).</span>
            </p>
          </>
        ) : (
          <>
            <Badge tone="warn">Belum diganti backup</Badge>
            <p className="text-xs text-slate-600">Backup tersedia di {c.estate.code}: <b>{units.length} unit</b>.</p>
            {user.role === "ASISTEN_KEBUN" &&
              (units.length ? (
                <SwapBackupButton caseId={c.id} caseNumber={c.number} estateCode={c.estate.code} units={units.map((u) => ({ id: u.id, imei: u.imei, code: u.backupCode ?? u.imei }))} className="w-full" />
              ) : (
                <p className="text-xs text-slate-500">Backup estate habis. Menunggu ROSIT mengisi ulang.</p>
              ))}
            {(user.role === "ROSIT" || user.role === "OPTR") && (
              <RefillBackupButton estateId={c.estateId} estateCode={c.estate.code} label={`Isi ulang backup ${c.estate.code}`} className="w-full" />
            )}
            <Link href={`/stok-backup?estate=${c.estate.code}`} className="block text-xs text-brand-700 hover:underline">Lihat stok {c.estate.code} →</Link>
          </>
        )}
      </div>
    </Card>
  );
}
