import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Boxes, Factory, Warehouse } from "lucide-react";
import { requireUser } from "@/lib/session";
import { backupOverview } from "@/lib/device-queries";
import { STAGE_LABEL, type Stage } from "@/lib/workflow";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Select, buttonClass, cn } from "@/components/ui";
import { CaseDetailButton } from "@/components/case-detail-popup";
import { RefillBackupButton } from "@/components/backup-buttons";
import { AddBackupButton, BackupInventory, OptrStockPanel, ReceiveVendorButton, type InventoryUnit } from "./backup-inventory";

/** Alur stok dari senior. Estimasi hari hanya panduan, bukan SLA (Q71). */
const FLOW = [
  { who: "Estate", text: "GPS rusak langsung diganti backup estate (±10% dari unit aktif)." },
  { who: "Estate → ROSIT", text: "Unit rusak dikirim ke ROSIT." },
  { who: "ROSIT → Estate", text: "ROSIT mengisi ulang backup estate dari stok region (±3 hari)." },
  { who: "ROSIT → OPTR → Vendor", text: "Notifikasi kebutuhan stok pengganti." },
  { who: "Vendor → OPTR", text: "Vendor mengirim stok ke OPTR (±2 hari)." },
  { who: "OPTR → ROSIT", text: "OPTR mengecek lalu mengirim ke stok ROSIT (±7 hari; total ±9 hari)." },
];

export default async function StokBackupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  if (user.role === "VENDOR") redirect("/");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const f = { region: one("region") || undefined, estate: one("estate") || undefined };
  const data = await backupOverview(user, f);
  const canAct = user.role === "ROSIT" || user.role === "OPTR";
  const isOptr = user.role === "OPTR";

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
  const estateInfo = new Map(data.perEstate.map((e) => [e.id, e]));

  return (
    <>
      <PageHeader
        title="Stok Backup GPS"
        subtitle="Backup ada di tiap estate untuk langsung mengganti GPS rusak. ROSIT memegang stok region untuk mengisi ulang backup estate; OPTR menyalurkan stok pengganti dari vendor."
        right={
          canAct ? (
            <div className="flex flex-wrap gap-2">
              <AddBackupButton regions={data.regions.map((r) => ({ code: r.code, estates: r.estates.map((e) => e.code) }))} />
              {isOptr && <ReceiveVendorButton />}
            </div>
          ) : undefined
        }
      />

      <div className={cn("mb-5 grid gap-4 sm:grid-cols-2", isOptr ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
        <Stat icon={<Boxes className="h-4 w-4" />} label="Backup di estate" value={data.stats.atEstate} hint={`${data.stats.belowTarget} estate di bawah target 10%`} tone="green" />
        <Stat icon={<Warehouse className="h-4 w-4" />} label="Stok ROSIT (region)" value={data.stats.atRosit} hint="Untuk mengisi ulang backup estate" tone="amber" />
        {isOptr && <Stat icon={<Factory className="h-4 w-4" />} label="Stok dari vendor di OPTR" value={data.stats.atOptr} hint="Menunggu dicek & dikirim ke ROSIT" />}
        <Stat icon={<AlertTriangle className="h-4 w-4" />} label="GPS rusak belum diganti" value={data.stats.needs} hint="Pemanen belum memakai backup" tone="brand" highlight={data.stats.needs > 0} />
      </div>

      <details className="mb-5 rounded-lg border border-slate-200 bg-white text-sm">
        <summary className="cursor-pointer px-4 py-3 font-medium text-slate-800">Alur stok backup (panduan, bukan SLA)</summary>
        <ol className="grid gap-2 border-t border-slate-100 px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
          {FLOW.map((s, i) => (
            <li key={i} className="rounded-md bg-slate-50 px-3 py-2">
              <span className="text-xs font-semibold text-brand-700">{i + 1}. {s.who}</span>
              <span className="block text-xs text-slate-600">{s.text}</span>
            </li>
          ))}
        </ol>
      </details>

      <Card className="mb-5">
        <CardHeader
          title="GPS rusak – belum diganti backup"
          subtitle="Asisten mengganti dengan backup estate; bila backup estate habis, ROSIT mengisi ulang"
          right={<Badge tone={data.needs.length ? "warn" : "ok"}>{data.needs.length} kasus</Badge>}
        />
        {data.needs.length === 0 ? (
          <EmptyState>Semua GPS rusak sudah diganti backup.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                  <th className="px-4 py-2.5">Kasus / IMEI rusak</th>
                  <th className="px-4 py-2.5">Estate</th>
                  <th className="px-4 py-2.5">Tahap</th>
                  <th className="px-4 py-2.5">Dilaporkan</th>
                  <th className="px-4 py-2.5">Backup estate</th>
                  <th className="px-4 py-2.5 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {data.needs.map((c) => {
                  const backup = estateInfo.get(c.estateId)?.backup ?? 0;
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
                        <span className={cn("text-xs font-medium", backup ? "text-green-700" : "text-brand-700")}>{backup ? `${backup} tersedia` : "Kosong"}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {canAct && !backup ? (
                          <RefillBackupButton estateId={c.estateId} estateCode={c.estate.code} />
                        ) : user.role === "ASISTEN_KEBUN" && backup ? (
                          <Link href={`/kasus/${c.id}`} className={buttonClass("primary", "px-3 py-1.5 text-xs")}>Ganti backup</Link>
                        ) : (
                          <span className="text-xs text-slate-500">{backup ? "Menunggu Asisten mengganti" : "Menunggu ROSIT isi ulang"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {isOptr && (
        <Card className="mb-5">
          <CardHeader title="Stok dari vendor di OPTR" subtitle="Cek unit, lalu kirim ke stok ROSIT region" right={<Badge tone="blue">{data.optrUnits.length} unit</Badge>} />
          <OptrStockPanel
            units={data.optrUnits.map((u) => ({ id: u.id, imei: u.imei, received: fmtDate(u.createdAt) }))}
            regions={data.regions.map((r) => ({ id: r.id, code: r.code }))}
          />
        </Card>
      )}

      {user.role !== "ASISTEN_KEBUN" && (
        <Card className="mb-5">
          <CardHeader title="Stok ROSIT per region" subtitle="Target 10% dari unit aktif region (indikator saja)" />
          <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.perRegion.map((r) => (
              <div key={r.id} className={cn("rounded-md border px-3 py-2 text-sm", r.stock < r.target ? "border-brand-200 bg-brand-50/40" : "border-slate-200")}>
                <span className="flex items-center justify-between">
                  <b className="text-slate-900">{r.code}</b>
                  <span className={cn("text-xs font-medium", r.stock < r.target ? "text-brand-700" : "text-green-700")}>{r.stock} / {r.target}</span>
                </span>
                <span className="mt-1 block text-xs text-slate-500">{r.active.toLocaleString("id-ID")} unit aktif</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="mb-5">
        <CardHeader title="Backup per estate" subtitle="Tersedia / target 10% dari unit aktif estate · merah = di bawah target" />
        <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.perEstate.map((e) => {
            const low = e.backup < e.target;
            return (
              <div
                key={e.id}
                className={cn("rounded-md border px-3 py-2 text-sm", f.estate === e.code ? "border-brand-600 bg-brand-50" : low ? "border-brand-200 bg-brand-50/40" : "border-slate-200")}
              >
                <Link href={`/stok-backup?estate=${e.code}`} className="flex items-center justify-between hover:underline">
                  <b className="text-slate-900">{e.code}</b>
                  <span className={cn("text-xs font-medium", low ? "text-brand-700" : "text-green-700")}>{e.backup} / {e.target}</span>
                </Link>
                <span className="mt-1 block text-xs text-slate-500">
                  {e.region} · {e.active} unit aktif{e.needs > 0 && <span className="text-brand-700"> · {e.needs} belum diganti</span>}
                </span>
                {canAct && low && <RefillBackupButton estateId={e.id} estateCode={e.code} label="Isi ulang" variant="secondary" className="mt-2 px-2 py-1 text-xs" />}
              </div>
            );
          })}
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
          subtitle={canAct ? "Kirim stok ROSIT ke estate, atau pindahkan backup antar-estate di region yang sama." : "Backup GPS yang ada di estate Anda."}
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
