import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Boxes, PackageCheck, Truck } from "lucide-react";
import { requireUser } from "@/lib/session";
import { backupOverview } from "@/lib/device-queries";
import { STAGE_LABEL, type Stage } from "@/lib/workflow";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Select, buttonClass, cn } from "@/components/ui";
import { CaseDetailButton } from "@/components/case-detail-popup";
import { SendBackupButton } from "@/components/send-backup-button";
import { AddBackupButton, BackupInventory, type InventoryUnit } from "./backup-inventory";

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
    estate: u.backupEstate ? { id: u.backupEstate.id, code: u.backupEstate.code } : null,
    region: { id: u.backupRegionId ?? "", code: u.backupRegion?.code ?? "-" },
    loan: u.loans[0]
      ? { id: u.loans[0].id, estate: u.loans[0].estate.code, sentAt: fmtDate(u.loans[0].sentAt), reference: u.loans[0].reference, case: u.loans[0].case }
      : null,
  }));
  const estatesByRegion = Object.fromEntries(data.regions.map((r) => [r.id, r.estates.map((e) => ({ id: e.id, code: e.code }))]));
  const allEstates = data.regions.flatMap((r) => r.estates.map((e) => ({ code: e.code, region: r.code })));
  const stockByEstate = new Map(data.perEstate.map((e) => [e.id, e.available]));

  return (
    <>
      <PageHeader
        title="Stok Backup GPS"
        subtitle="Setiap estate punya stok GPS cadangan yang dipegang ROSIT. Saat ada GPS rusak, ROSIT langsung mengirim backup milik estate tersebut."
        right={canAct ? <AddBackupButton estates={allEstates} /> : undefined}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<Boxes className="h-4 w-4" />} label="Total unit backup" value={data.stats.total} hint={`${data.perEstate.filter((e) => e.total > 0).length} estate punya stok`} />
        <Stat icon={<PackageCheck className="h-4 w-4" />} label="Tersedia" value={data.stats.available} hint="Siap dikirim ROSIT" tone="green" />
        <Stat icon={<Truck className="h-4 w-4" />} label="Sedang dipinjam" value={data.stats.loaned} hint="Dipakai estate, kembali saat kasus ditutup" tone="amber" />
        <Stat icon={<AlertTriangle className="h-4 w-4" />} label="GPS rusak menunggu backup" value={data.stats.needs} hint={`${data.stats.emptyWithNeeds} estate stoknya kosong`} tone="brand" highlight={data.stats.needs > 0} />
      </div>

      {/* GPS rusak yang belum mendapat backup */}
      <Card className="mb-5">
        <CardHeader
          title="GPS rusak – butuh backup"
          subtitle="Muncul sejak laporan diterima ROSIT, sampai estate menerima backup"
          right={<Badge tone={data.needs.length ? "warn" : "ok"}>{data.needs.length} kasus</Badge>}
        />
        {data.needs.length === 0 ? (
          <EmptyState>Semua GPS rusak sudah mendapat backup.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                  <th className="px-4 py-2.5">Kasus / IMEI rusak</th>
                  <th className="px-4 py-2.5">Estate</th>
                  <th className="px-4 py-2.5">Tahap</th>
                  <th className="px-4 py-2.5">Dilaporkan</th>
                  <th className="px-4 py-2.5">Stok estate</th>
                  {canAct && <th className="px-4 py-2.5 text-right">Tindakan</th>}
                </tr>
              </thead>
              <tbody>
                {data.needs.map((c) => {
                  const avail = stockByEstate.get(c.estateId) ?? 0;
                  return (
                    <tr key={c.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-4 py-2.5">
                        <CaseDetailButton caseId={c.id} label={c.number} />
                        <p className="text-xs text-slate-500">{c.device.imei}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{c.estate.code}</td>
                      <td className="px-4 py-2.5"><Badge tone="blue">{STAGE_LABEL[c.stage as Stage]}</Badge></td>
                      <td className="px-4 py-2.5 text-slate-600">{fmtDate(c.reportedAt)}</td>
                      <td className="px-4 py-2.5">
                        <span className={cn("text-xs font-medium", avail ? "text-green-700" : "text-brand-700")}>{avail ? `${avail} tersedia` : "Kosong"}</span>
                      </td>
                      {canAct && (
                        <td className="px-4 py-2.5 text-right">
                          <SendBackupButton caseId={c.id} caseNumber={c.number} estateId={c.estateId} estateCode={c.estate.code} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Ringkasan stok per estate */}
      <Card className="mb-5">
        <CardHeader title="Stok per estate" subtitle="Klik estate untuk melihat unitnya" />
        <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.perEstate.map((e) => (
            <Link
              key={e.id}
              href={`/stok-backup?estate=${e.code}`}
              className={cn(
                "rounded-md border px-3 py-2 text-sm hover:bg-slate-50",
                f.estate === e.code ? "border-brand-600 bg-brand-50" : e.needs > 0 && e.available === 0 ? "border-brand-200" : "border-slate-200",
              )}
            >
              <span className="flex items-center justify-between">
                <b className="text-slate-900">{e.code}</b>
                <span className="text-[11px] text-slate-500">{e.region}</span>
              </span>
              <span className="mt-1 block text-xs text-slate-600">
                <span className="text-green-700">{e.available} siap</span> · {e.loaned} dipinjam
                {e.needs > 0 && <span className="text-brand-700"> · {e.needs} butuh</span>}
              </span>
            </Link>
          ))}
        </div>
      </Card>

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
              {allEstates.map((e) => <option key={e.code}>{e.code}</option>)}
            </Select>
            <Button type="submit" variant="secondary">Terapkan</Button>
            <Link href="/stok-backup" className={buttonClass("secondary")}>Atur ulang</Link>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Inventaris unit backup"
          subtitle={canAct ? "Kirim backup ke estate pemiliknya, catat kembali, atau pindahkan antar-estate di region yang sama." : "Stok backup estate Anda (dipegang ROSIT)."}
        />
        <BackupInventory units={units} estatesByRegion={estatesByRegion} canAct={canAct} />
      </Card>
    </>
  );
}

function Stat({ icon, label, value, hint, tone, highlight }: { icon: React.ReactNode; label: string; value: number; hint: string; tone?: "green" | "amber" | "brand"; highlight?: boolean }) {
  const chip = tone === "green" ? "bg-green-50 text-green-700" : tone === "amber" ? "bg-amber-50 text-amber-700" : tone === "brand" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-700";
  return (
    <Card className={cn("p-5", highlight && "border-2 border-brand-600")}>
      <p className="flex items-center gap-2 text-sm font-medium text-slate-700"><span className={cn("flex h-7 w-7 items-center justify-center rounded-md", chip)}>{icon}</span>{label}</p>
      <p className="mt-3 text-3xl font-semibold text-slate-900">{value.toLocaleString("id-ID")}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </Card>
  );
}
