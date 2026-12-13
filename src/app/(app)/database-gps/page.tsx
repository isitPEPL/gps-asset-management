import Link from "next/link";
import { requireUser } from "@/lib/session";
import { listDevices, parseDeviceFilters } from "@/lib/device-queries";
import { filterOptions } from "@/lib/case-queries";
import { warrantyDaysLeft } from "@/lib/warranty";
import { Button, Card, CardHeader, EmptyState, Input, PageHeader, Select, buttonClass, cn } from "@/components/ui";
import { DeviceStatusBadge } from "@/components/device-badges";
import { DeviceTools, RegisterDeviceButton } from "./device-tools";
import { prisma } from "@/lib/db";
import { DeviceHistoryProvider, RiwayatCell, SelectableRow } from "./device-selection";

export default async function DatabaseGpsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const f = parseDeviceFilters(await searchParams);
  const [list, options, psmRows] = await Promise.all([
    listDevices(user, f),
    filterOptions(user),
    prisma.region.findMany({ distinct: ["psm"], select: { psm: true }, orderBy: { psm: "asc" } }),
  ]);
  const psmList = psmRows.map((r) => r.psm).filter((p): p is string => !!p);
  const isOptr = user.role === "OPTR";
  const divisions =
    user.role === "KTU" && user.estate
      ? (await prisma.division.findMany({ where: { estateId: user.estate.id }, select: { code: true }, orderBy: { code: "asc" } })).map((d) => d.code)
      : [];
  const qs = (extra: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    const all = { q: f.q, psm: f.psm, estate: f.estate, region: f.region, status: f.status, page: f.page, ...extra };
    for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) sp.set(k, String(v));
    const s = sp.toString();
    return `/database-gps${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Database GPS per IMEI"
        subtitle={`${list.stats.all} perangkat · ${list.stats.operasional} operasional + ${list.stats.backup} backup`}
      />

      <Card className="mb-5 p-5">
        <form method="get" action="/database-gps" className="space-y-3">
          <p className="text-xs font-medium text-slate-700">Cari perangkat</p>
          <div className="flex flex-wrap gap-2">
            <Input name="q" defaultValue={f.q} placeholder="Cari IMEI / No. aset / divisi / pemanen / kode backup" className="min-w-[220px] flex-1" />
            <Button type="submit">Cari</Button>
            {user.role === "OPTR" && psmList.length > 1 && (
              <Select name="psm" defaultValue={f.psm ?? ""} className="w-auto">
                <option value="">PSM: Semua</option>
                {psmList.map((p) => <option key={p} value={p}>PSM {p}</option>)}
              </Select>
            )}
            {options.regions.length > 1 && (
              <Select name="region" defaultValue={f.region ?? ""} className="w-auto">
                <option value="">Region: Semua</option>
                {options.regions.map((r) => <option key={r}>{r}</option>)}
              </Select>
            )}
            <Select name="estate" defaultValue={f.estate ?? ""} className="w-auto">
              <option value="">Estate: Semua</option>
              {options.estates.map((e) => <option key={e}>{e}</option>)}
            </Select>
            <Select name="status" defaultValue={f.status ?? ""} className="w-auto">
              <option value="">Status: Semua</option>
              <option value="AKTIF">Aktif</option>
              <option value="REPAIR">Repair</option>
              <option value="BACKUP">Backup</option>
              <option value="DIGANTI_MENUNGGU">Menunggu keputusan</option>
              <option value="HILANG">Hilang</option>
              <option value="AFKIR">Afkir</option>
            </Select>
            <Link href="/database-gps" className={buttonClass("secondary")}>Atur ulang</Link>
          </div>
        </form>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {(["AKTIF", "REPAIR", "BACKUP", "DIGANTI_MENUNGGU", "HILANG", "AFKIR"] as const).map((s) => (
            <Link key={s} href={qs({ status: f.status === s ? undefined : s, page: 1, imei: undefined })} className={cn("rounded", f.status === s && "ring-2 ring-brand-300")}>
              <DeviceStatusBadge status={s} />
              <span className="ml-1 text-slate-600">{list.stats.byStatus[s]}</span>
            </Link>
          ))}
        </div>
        {isOptr && <DeviceTools estates={options.estates} />}
        {user.role === "KTU" && user.estate && <RegisterDeviceButton estate={user.estate.code} divisions={divisions} />}
      </Card>

      <DeviceHistoryProvider isOptr={isOptr} initialImei={f.imei}>
      <Card className="mb-5 scroll-mt-4" id="daftar-perangkat">
        <CardHeader title="Daftar perangkat" subtitle="Klik baris untuk membuka riwayat perangkat" right={<span className="text-xs text-slate-500">{list.total} perangkat</span>} />
        {list.rows.length === 0 ? (
          <EmptyState>Tidak ada perangkat yang cocok.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                  <th className="px-4 py-2.5">IMEI / No. aset</th>
                  <th className="px-4 py-2.5">Estate / Divisi</th>
                  <th className="px-4 py-2.5">Pemanen</th>
                  <th className="px-4 py-2.5">Kepemilikan</th>
                  <th className="px-4 py-2.5">Garansi</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Riwayat</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((d) => {
                  const left = warrantyDaysLeft(d.warrantyStart);
                  const moved = d.ownerEstateId && d.userEstateId && d.ownerEstateId !== d.userEstateId;
                  return (
                    <SelectableRow key={d.id} imei={d.imei}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{d.imei}</p>
                        <p className="text-xs text-slate-500">{d.assetNo ?? d.backupCode ?? "-"}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {d.kind === "BACKUP" ? (d.backupEstate ? `Backup ${d.backupEstate.code}` : `Stok ${d.backupRegion?.code ?? "-"}`) : (d.userEstate?.code ?? "-")}
                        {moved && <span className="ml-1 text-xs text-amber-700">(beredar)</span>}
                        {d.division && <span className="block text-xs text-slate-500">{d.division}</span>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{d.pemanen ?? "-"}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{d.ownership ?? (d.kind === "BACKUP" ? "Backup ROSIT" : "-")}</td>
                      <td className="px-4 py-2.5">{left === null ? "-" : left > 0 ? <span className="text-slate-700">Warranty · {left} hr</span> : <span className="text-red-700">Habis</span>}</td>
                      <td className="px-4 py-2.5"><DeviceStatusBadge status={d.status} /></td>
                      <td className="px-4 py-2.5 text-right">
                        <RiwayatCell imei={d.imei} />
                      </td>
                    </SelectableRow>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>Halaman {list.page} dari {list.pages}</span>
          <div className="flex gap-1">
            {list.page > 1 && <Link className={buttonClass("secondary", "px-2.5 py-1 text-xs")} href={qs({ page: list.page - 1 })}>Sebelumnya</Link>}
            {list.page < list.pages && <Link className={buttonClass("secondary", "px-2.5 py-1 text-xs")} href={qs({ page: list.page + 1 })}>Berikutnya</Link>}
          </div>
        </div>
      </Card>

      </DeviceHistoryProvider>
    </>
  );
}
