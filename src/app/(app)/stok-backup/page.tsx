import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { backupOverview } from "@/lib/device-queries";
import { STAGE_LABEL, type Stage } from "@/lib/workflow";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Select, StatCard, buttonClass } from "@/components/ui";
import { BackupInventory, type InventoryUnit, type NeedCase } from "./backup-inventory";

export default async function StokBackupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  if (user.role === "VENDOR") redirect("/");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const f = { region: one("region") || undefined, estate: one("estate") || undefined };
  const data = await backupOverview(user, f);
  const canAct = user.role === "ROSIT" || user.role === "OPTR";

  const units: InventoryUnit[] = data.units.map((u) => ({
    id: u.id,
    imei: u.imei,
    code: u.backupCode ?? u.imei,
    region: { id: u.backupRegionId ?? "", code: u.backupRegion?.code ?? "-" },
    loan: u.loans[0]
      ? { id: u.loans[0].id, estate: u.loans[0].estate.code, sentAt: fmtDate(u.loans[0].sentAt), reference: u.loans[0].reference, case: u.loans[0].case }
      : null,
  }));
  const needs: NeedCase[] = data.needs.map((c) => ({
    id: c.id, number: c.number, estateId: c.estateId, estateCode: c.estate.code, regionId: c.regionId,
    stage: STAGE_LABEL[c.stage as Stage], imei: c.device.imei,
  }));
  const estatesByRegion = Object.fromEntries(data.regions.map((r) => [r.id, r.estates.map((e) => ({ id: e.id, code: e.code }))]));
  const allEstates = data.regions.flatMap((r) => r.estates.map((e) => e.code));

  return (
    <>
      <PageHeader title="Stok Backup" subtitle={`Saldo stok dan peminjaman GPS backup ROSIT · ${data.regions.map((r) => r.code).join(", ") || "-"}`} />

      {user.role !== "ASISTEN_KEBUN" && (
        <Card className="mb-5 p-4">
          <form method="get" action="/stok-backup" className="flex flex-wrap gap-2">
            {data.regions.length > 1 && (
              <Select name="region" defaultValue={f.region ?? ""} className="w-auto">
                <option value="">Region: Semua</option>
                {data.regions.map((r) => <option key={r.id}>{r.code}</option>)}
              </Select>
            )}
            <Select name="estate" defaultValue={f.estate ?? ""} className="w-auto">
              <option value="">Estate: Semua</option>
              {allEstates.map((e) => <option key={e}>{e}</option>)}
            </Select>
            <Button type="submit" variant="secondary">Terapkan</Button>
            <Link href="/stok-backup" className={buttonClass("secondary")}>Atur ulang</Link>
          </form>
        </Card>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Total backup" value={`${data.stats.total} unit`} hint="Seluruhnya dikelola ROSIT" />
        <StatCard label="Tersedia" value={`${data.stats.available} unit`} hint="Siap dikirim ke estate" />
        <StatCard label="Sedang dipinjam" value={`${data.stats.loaned} unit`} hint="Di estate, menunggu kasus selesai" />
      </div>

      {user.role !== "ASISTEN_KEBUN" && (
        <Card className="mb-5">
          <CardHeader
            title="Kasus yang butuh backup"
            subtitle="Unit sudah meninggalkan estate (di OPTR / vendor) dan estate belum menerima backup."
            right={<Badge tone={data.needs.length ? "warn" : "ok"}>{data.needs.length} kasus</Badge>}
          />
          {data.needs.length === 0 ? (
            <EmptyState>Semua estate dengan unit di perbaikan sudah menerima backup.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {data.needs.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                  <span>
                    <Link href={`/kasus/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.number}</Link>
                    <span className="ml-2 text-slate-600">{c.estate.code} · IMEI {c.device.imei} · {STAGE_LABEL[c.stage as Stage]}</span>
                  </span>
                  <span className="text-xs text-slate-500">Dilaporkan {fmtDate(c.reportedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <CardHeader title="Inventaris backup IMEI" subtitle={canAct ? "Kirim backup ke estate yang membutuhkan; catat kembali bila unit dikembalikan." : "Backup yang sedang dipinjam estate Anda."} />
        <BackupInventory units={units} needs={needs} estatesByRegion={estatesByRegion} canAct={canAct} />
      </Card>
    </>
  );
}
