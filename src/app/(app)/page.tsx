import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Clock, Cpu, FolderOpen, ShieldCheck } from "lucide-react";
import { requireUser, scopeLabel } from "@/lib/session";
import { roleLabel } from "@/lib/roles";
import { getDashboard, dashOptions, parseDashFilters, PERIODES } from "@/lib/dashboard-queries";
import { caseStats, listCases } from "@/lib/case-queries";
import { Card, CardHeader, cn } from "@/components/ui";
import { CaseTable } from "@/components/case-table";
import { DashFilters } from "@/components/dash-filters";
import { BarList, DonutChart, Progress, StageChart, TrendChart } from "@/components/charts";

const fmt = (n: number) => n.toLocaleString("id-ID");
const pct = (n: number) => `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  if (user.role === "KTU") redirect("/database-gps");
  const f = parseDashFilters(await searchParams);
  const [d, options, recent, stats] = await Promise.all([
    getDashboard(user, f),
    dashOptions(user),
    listCases(user, { psm: f.psm, region: f.region, estate: f.estate, divisi: f.division, page: 1 }),
    caseStats(user),
  ]);
  const scope = scopeLabel(user);

  // Tautan drill-down membawa filter wilayah yang sedang aktif
  const area = (extra: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    const all = { psm: f.psm, region: f.region, estate: f.estate, divisi: f.division, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) sp.set(k, v);
    return sp.toString() ? `?${sp}` : "";
  };
  const kasus = (extra: Record<string, string | undefined>) => `/kasus${area(extra)}`;
  const gps = (extra: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ psm: f.psm, region: f.region, estate: f.estate, ...extra })) if (v) sp.set(k, v);
    if (f.division) sp.set("q", f.division);
    return `/database-gps${sp.size ? `?${sp}` : ""}`;
  };

  const periodeLabel = PERIODES.find((p) => p.value === f.periode)?.label ?? "Semua waktu";
  const areaLabel = [f.psm && `PSM ${f.psm}`, f.region, f.estate, f.division].filter(Boolean).join(" · ") || scope.line1;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">{areaLabel} · Ringkasan operasional</p>
          <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {roleLabel(user.role, user.jabatan)} · {periodeLabel} · data per {new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}
          </p>
        </div>
        <DashFilters options={options} value={f} periodes={PERIODES} />
      </div>

      {stats.queue > 0 && (
        <Link href="/kasus?giliran=1" className="mb-5 flex items-center justify-between rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900 hover:bg-brand-100">
          <span><b>{fmt(stats.queue)} kasus</b> menunggu tindakan Anda.</span>
          <span className="font-medium">Lihat daftar →</span>
        </Link>
      )}

      {/* ── KPI */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={<Cpu className="h-4 w-4" />}
          title="GPS Aktif"
          value={pct(d.devices.aktifPct)}
          tone="green"
          sub={`${fmt(d.devices.AKTIF)} / ${fmt(d.devices.total)} unit`}
          progress={d.devices.aktifPct}
          footer={<>Repair <b>{fmt(d.devices.REPAIR)}</b> · Afkir <b>{fmt(d.devices.AFKIR)}</b> · Hilang <b>{fmt(d.devices.HILANG)}</b></>}
          href={gps({})}
        />
        <Kpi
          icon={<FolderOpen className="h-4 w-4" />}
          title="Kasus Terbuka"
          value={fmt(d.cases.active)}
          tone="brand"
          highlight
          sub={`${pct(d.cases.activePct)} dari ${fmt(d.cases.total)} kasus`}
          progress={d.cases.activePct}
          footer={<Delta now={d.compare.reportedThis} last={d.compare.reportedLast} label="laporan baru bulan ini" upIsGood={false} />}
          href={kasus({ status: "aktif" })}
        />
        <Kpi
          icon={<ShieldCheck className="h-4 w-4" />}
          title="Penyelesaian"
          value={pct(d.cases.donePct)}
          tone="green"
          sub={`${fmt(d.cases.done)} / ${fmt(d.cases.total)} kasus selesai`}
          progress={d.cases.donePct}
          footer={<Delta now={d.compare.closedThis} last={d.compare.closedLast} label="ditutup bulan ini" upIsGood />}
          href={kasus({ status: "selesai" })}
        />
        <Kpi
          icon={<Clock className="h-4 w-4" />}
          title="Rata-rata Lama Perbaikan"
          value={d.cases.avgDays === null ? "–" : `${d.cases.avgDays.toLocaleString("id-ID", { maximumFractionDigits: 1 })} hari`}
          tone="amber"
          sub="Dari laporan sampai kasus ditutup"
          footer={<>Sedang di vendor: <b>{fmt(d.cases.atVendor)}</b> kasus</>}
          href={kasus({ stage: "PERBAIKAN_VENDOR" })}
        />
      </div>

      {/* ── Tahap & status unit */}
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Kasus aktif per tahap" subtitle="Klik batang untuk membuka daftar kasus di tahap itu" right={<span className="text-xs text-slate-500">{fmt(d.cases.active)} aktif</span>} />
          <div className="p-4">
            <StageChart data={d.byStage.map((s) => ({ label: s.label, owner: s.owner, value: s.value, href: kasus({ stage: s.stage }) }))} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Status unit GPS" subtitle="Klik untuk membuka Database GPS" />
          <div className="p-5">
            <DonutChart
              centerValue={fmt(d.devices.total)}
              centerLabel="unit"
              data={[
                { label: "Aktif", value: d.devices.AKTIF, color: "#16a34a", href: gps({ status: "AKTIF" }) },
                { label: "Repair", value: d.devices.REPAIR, color: "#f59e0b", href: gps({ status: "REPAIR" }) },
                { label: "Afkir", value: d.devices.AFKIR, color: "#a80a0f", href: gps({ status: "AFKIR" }) },
                { label: "Hilang", value: d.devices.HILANG, color: "#404041", href: gps({ status: "HILANG" }) },
                { label: "Backup", value: d.devices.BACKUP, color: "#94a3b8", href: gps({ status: "BACKUP" }) },
                { label: "Menunggu keputusan", value: d.devices.DIGANTI_MENUNGGU, color: "#c084fc", href: gps({ status: "DIGANTI_MENUNGGU" }) },
              ].filter((x) => x.value > 0 || ["Aktif", "Repair", "Afkir", "Hilang"].includes(x.label))}
            />
          </div>
        </Card>
      </div>

      {/* ── Tren */}
      <Card className="mb-5">
        <CardHeader
          title="Tren kasus 12 bulan"
          subtitle="Jumlah laporan masuk dan kasus selesai per bulan"
          right={
            <span className="flex gap-3 text-xs text-slate-600">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-brand-700" /> Dilaporkan</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-green-600" /> Selesai</span>
            </span>
          }
        />
        <div className="p-4"><TrendChart data={d.trend} /></div>
      </Card>

      {/* ── Kerusakan */}
      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Kerusakan per part" subtitle="Klik untuk melihat kasusnya" right={<span className="text-xs text-slate-500">{fmt(d.cases.total)} kasus</span>} />
          <div className="p-5">
            <BarList data={d.byPart.map((p) => ({ label: p.label, value: p.value, href: kasus({ bagian: p.label }) }))} />
          </div>
        </Card>
        <div className="grid gap-5">
          <Card>
            <CardHeader title="Jenis kerusakan" subtitle="Product Defect vs User Factor" />
            <div className="p-5">
              <DonutChart
                centerValue={fmt(d.cases.total)}
                centerLabel="kasus"
                data={d.byCategory.map((c) => ({
                  label: c.label,
                  value: c.value,
                  color: c.key === "DEVICE_ERROR" ? "#a80a0f" : c.key === "HUMAN_ERROR" ? "#f59e0b" : c.key === "LAINNYA" ? "#404041" : "#cbd5e1",
                  href: kasus({ kategori: c.key }),
                }))}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Penyebab rusak permanen" subtitle="Unit tidak dapat diperbaiki" />
            <div className="p-5">
              <BarList data={d.causes} color="#404041" empty="Tidak ada unit rusak permanen pada filter ini." />
            </div>
          </Card>
        </div>
      </div>

      {/* ── Wilayah */}
      <div className="mb-5 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader title="Estate dengan kasus aktif terbanyak" subtitle="Top 10" />
          <div className="p-5">
            <BarList
              data={d.topEstates.filter((e) => e.active > 0).map((e) => ({ label: e.estate, sub: `${e.region} · ${fmt(e.total)} total`, value: e.active, href: kasus({ estate: e.estate, status: "aktif" }) }))}
              empty="Tidak ada kasus aktif."
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Ringkasan per region" subtitle="Warna = jumlah kasus per 100 unit GPS (makin gelap makin banyak)" />
          <RegionHeatmap rows={d.regionRows} href={(r) => `/${area({ region: r })}`} />
        </Card>
      </div>

      {/* ── Laporan terbaru */}
      <Card>
        <CardHeader title="Laporan terbaru" right={<Link href={kasus({})} className="text-xs font-medium text-brand-700 hover:underline">Lihat semua →</Link>} />
        <CaseTable rows={recent.rows.slice(0, 8)} columns={["region", "estate", "kerusakan", "tahap"]} />
      </Card>
    </>
  );
}

function Kpi({
  icon, title, value, sub, progress, footer, href, tone, highlight,
}: {
  icon: React.ReactNode; title: string; value: string; sub: string; progress?: number; footer?: React.ReactNode; href: string; tone: "brand" | "green" | "amber"; highlight?: boolean;
}) {
  const color = tone === "green" ? "text-green-700" : tone === "amber" ? "text-amber-600" : "text-brand-700";
  const chip = tone === "green" ? "bg-green-50 text-green-700" : tone === "amber" ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-700";
  return (
    <Link href={href} className={cn("group block rounded-lg border bg-white p-5 transition hover:shadow-md", highlight ? "border-2 border-brand-600" : "border-slate-200")}>
      <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-md", chip)}>{icon}</span>
        {title}
        <span className="ml-auto text-slate-300 group-hover:text-slate-500">›</span>
      </div>
      <p className={cn("mt-3 text-3xl font-semibold", color)}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
      {progress !== undefined && <Progress value={progress} tone={tone} />}
      {footer && <p className="mt-3 text-xs text-slate-600">{footer}</p>}
    </Link>
  );
}

function Delta({ now, last, label, upIsGood }: { now: number; last: number; label: string; upIsGood: boolean }) {
  const diff = now - last;
  const good = diff === 0 ? null : upIsGood ? diff > 0 : diff < 0;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <b>{fmt(now)}</b> {label}
      {diff !== 0 && (
        <span className={cn("inline-flex items-center rounded px-1 text-[11px] font-medium", good ? "bg-green-50 text-green-700" : "bg-brand-50 text-brand-700")}>
          {diff > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
          {Math.abs(diff)} vs bulan lalu
        </span>
      )}
    </span>
  );
}

function RegionHeatmap({ rows, href }: { rows: Awaited<ReturnType<typeof getDashboard>>["regionRows"]; href: (region: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.rate));
  if (!rows.length) return <p className="px-5 py-8 text-center text-sm text-slate-500">Tidak ada data.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
            <th className="px-3 py-2">PSM</th>
            <th className="px-3 py-2">Region</th>
            <th className="px-3 py-2 text-right">Unit</th>
            <th className="px-3 py-2 text-right">Aktif</th>
            <th className="px-3 py-2 text-right">Repair</th>
            <th className="px-3 py-2 text-right">Afkir</th>
            <th className="px-3 py-2 text-right">Kasus aktif</th>
            <th className="px-3 py-2 text-right">Kasus / 100 unit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const a = r.rate / max;
            return (
              <tr key={r.region} className="border-b border-slate-100 last:border-0">
                <td className="px-3 py-2 text-slate-500">{r.psm ?? "-"}</td>
                <td className="px-3 py-2"><Link href={href(r.region)} className="font-medium text-brand-700 hover:underline">{r.region}</Link></td>
                <td className="px-3 py-2 text-right">{fmt(r.devices)}</td>
                <td className="px-3 py-2 text-right text-green-700">{fmt(r.aktif)}</td>
                <td className="px-3 py-2 text-right text-amber-700">{fmt(r.repair)}</td>
                <td className="px-3 py-2 text-right text-brand-700">{fmt(r.afkir)}</td>
                <td className="px-3 py-2 text-right font-medium">{fmt(r.aktifKasus)}</td>
                <td className="px-3 py-2 text-right">
                  <span
                    className="inline-block min-w-14 rounded px-2 py-0.5 text-xs font-semibold"
                    style={{ background: `rgba(168,10,15,${0.08 + a * 0.82})`, color: a > 0.45 ? "#fff" : "#6e0d10" }}
                  >
                    {r.rate.toLocaleString("id-ID", { maximumFractionDigits: 1 })}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
