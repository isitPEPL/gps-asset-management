import Link from "next/link";
import { requireUser } from "@/lib/session";
import { listDevices, getDeviceDetail, parseDeviceFilters } from "@/lib/device-queries";
import { filterOptions } from "@/lib/case-queries";
import { warrantyDaysLeft, warrantyEnd } from "@/lib/warranty";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { STAGE_LABEL, type Stage } from "@/lib/workflow";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Select, buttonClass, cn } from "@/components/ui";
import { DeviceStatusBadge } from "@/components/device-badges";
import { DeviceTools } from "./device-tools";
import { DecisionButtons } from "./decision-buttons";
import { EditDeviceButton } from "./edit-device";
import { prisma } from "@/lib/db";
import { DeviceSelectionProvider, PanelNav, RiwayatCell, ScrollToPanelOnChange, SelectableRow } from "./device-selection";

export default async function DatabaseGpsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const f = parseDeviceFilters(await searchParams);
  const [list, options, selected, psmRows] = await Promise.all([
    listDevices(user, f),
    filterOptions(user),
    f.imei ? getDeviceDetail(user, f.imei) : Promise.resolve(null),
    prisma.region.findMany({ distinct: ["psm"], select: { psm: true }, orderBy: { psm: "asc" } }),
  ]);
  const psmList = psmRows.map((r) => r.psm).filter((p): p is string => !!p);
  const isOptr = user.role === "OPTR";
  const qs = (extra: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    const all = { q: f.q, psm: f.psm, estate: f.estate, region: f.region, status: f.status, page: f.page, imei: f.imei, ...extra };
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
            <Link key={s} href={qs({ status: f.status === s ? undefined : s, page: 1, imei: undefined })} className={cn("rounded", f.status === s && "ring-2 ring-blue-300")}>
              <DeviceStatusBadge status={s} />
              <span className="ml-1 text-slate-600">{list.stats.byStatus[s]}</span>
            </Link>
          ))}
        </div>
        {isOptr && <DeviceTools regions={options.regions} estates={options.estates} />}
      </Card>

      <DeviceSelectionProvider>
      <Card className="mb-5 scroll-mt-4" id="daftar-perangkat">
        <CardHeader title="Daftar perangkat" subtitle="Klik baris untuk melihat riwayat perangkat" right={<span className="text-xs text-slate-500">{list.total} perangkat</span>} />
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
                    <SelectableRow key={d.id} imei={d.imei} href={qs({ imei: d.imei })} selected={f.imei === d.imei}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{d.imei}</p>
                        <p className="text-xs text-slate-500">{d.assetNo ?? d.backupCode ?? "-"}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {d.kind === "BACKUP" ? `Stok ${d.backupRegion?.code ?? "-"}` : (d.userEstate?.code ?? "-")}
                        {moved && <span className="ml-1 text-xs text-amber-700">(beredar)</span>}
                        {d.division && <span className="block text-xs text-slate-500">{d.division}</span>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{d.pemanen ?? "-"}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{d.ownership ?? (d.kind === "BACKUP" ? "Backup ROSIT" : "-")}</td>
                      <td className="px-4 py-2.5">{left === null ? "-" : left > 0 ? <span className="text-slate-700">Warranty · {left} hr</span> : <span className="text-red-700">Habis</span>}</td>
                      <td className="px-4 py-2.5"><DeviceStatusBadge status={d.status} /></td>
                      <td className="px-4 py-2.5 text-right">
                        <RiwayatCell imei={d.imei} selected={f.imei === d.imei} />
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

      {f.imei && (
        <section id="riwayat" className="scroll-mt-4">
        <ScrollToPanelOnChange imei={f.imei} />
        <PanelNav closeHref={qs({ imei: undefined })} />
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          {!selected ? (
            <Card className="p-5 text-sm text-slate-500 lg:col-span-2">IMEI {f.imei} tidak ditemukan atau di luar cakupan Anda.</Card>
          ) : (
            <>
              <Card className="h-fit">
                <CardHeader title={`IMEI terpilih · ${selected.imei}`} />
                <div className="space-y-1.5 p-5 text-sm text-slate-700">
                  <p>No. aset: {selected.assetNo ?? "-"}{selected.backupCode && ` · ${selected.backupCode}`}</p>
                  {selected.kind === "BACKUP" ? (
                    <p>Stok backup region {selected.backupRegion?.code ?? "-"}</p>
                  ) : (
                    <p>Estate: {selected.userEstate?.code ?? "-"} · {selected.userEstate?.region.code ?? "-"}{selected.ownerEstate && selected.ownerEstate.id !== selected.userEstate?.id && ` (asal ${selected.ownerEstate.code})`}</p>
                  )}
                  <p>Divisi: {selected.division ?? "-"}{selected.userEstate?.region.psm && ` · PSM ${selected.userEstate.region.psm}`}</p>
                  <p>Pemanen: {selected.pemanen ?? "-"}</p>
                  <p>Kepemilikan: {selected.ownership ?? (selected.kind === "BACKUP" ? "Backup ROSIT" : "-")}</p>
                  <p>Vendor: {selected.vendor?.name ?? "-"}</p>
                  <p>Tgl instalasi: {fmtDate(selected.installDate)}</p>
                  <p>
                    Garansi: {selected.warrantyStart ? `${fmtDate(selected.warrantyStart)} – ${fmtDate(warrantyEnd(selected.warrantyStart))}` : "-"}
                    {" · "}
                    {(() => { const l = warrantyDaysLeft(selected.warrantyStart); return l === null ? "-" : l > 0 ? `sisa ${l} hari` : "habis"; })()}
                  </p>
                  <div className="pt-1"><DeviceStatusBadge status={selected.status} /></div>
                  {selected.replaces && <p className="text-xs text-slate-500">Menggantikan IMEI <Link className="text-blue-700 hover:underline" href={qs({ imei: selected.replaces.imei })}>{selected.replaces.imei}</Link></p>}
                  {selected.replacedBy && <p className="text-xs text-slate-500">Digantikan oleh IMEI <Link className="text-blue-700 hover:underline" href={qs({ imei: selected.replacedBy.imei })}>{selected.replacedBy.imei}</Link></p>}
                  {selected.loans.map((l) => (
                    <p key={l.id} className="text-xs text-blue-800">Sedang dipinjam {l.estate.code}{l.case && ` untuk ${l.case.number}`} sejak {fmtDate(l.sentAt)}</p>
                  ))}
                  {[...selected.cases, ...selected.replacementFor].slice(0, 1).map((c) => (
                    <div key={c.id} className="pt-2">
                      <Badge tone="warn">Kasus aktif {c.number} · {STAGE_LABEL[c.stage as Stage]}</Badge>
                      <Link href={`/kasus/${c.id}`} className={buttonClass("primary", "mt-3 w-full")}>Buka detail kasus</Link>
                    </div>
                  ))}
                  {isOptr && selected.status === "DIGANTI_MENUNGGU" && <DecisionButtons deviceId={selected.id} imei={selected.imei} />}
                  {isOptr && (
                    <EditDeviceButton
                      device={{
                        id: selected.id, imei: selected.imei, assetNo: selected.assetNo, division: selected.division,
                        installDate: selected.installDate?.toISOString().slice(0, 10) ?? null,
                        warrantyStart: selected.warrantyStart?.toISOString().slice(0, 10) ?? null,
                      }}
                    />
                  )}
                </div>
              </Card>
              <Card>
                <CardHeader title="Riwayat perangkat" subtitle="Terbaru di atas" />
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
                        <th className="px-4 py-2">Tanggal</th>
                        <th className="px-4 py-2">Perubahan / aktivitas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.events.map((e) => (
                        <tr key={e.id} className="border-b border-slate-100 last:border-0 align-top">
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">{fmtDateTime(e.occurredAt)}</td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {e.description}
                            {e.case && <Link href={`/kasus/${e.case.id}`} className="ml-2 text-xs text-blue-700 hover:underline">{e.case.number}</Link>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>
        </section>
      )}
      </DeviceSelectionProvider>
    </>
  );
}
