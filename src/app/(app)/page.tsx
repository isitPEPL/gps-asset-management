import Link from "next/link";
import { requireUser } from "@/lib/session";
import { caseStats, filterOptions, listCases, parseFilters } from "@/lib/case-queries";
import { Card, CardHeader, PageHeader, StatCard, buttonClass } from "@/components/ui";
import { CaseTable, Pagination } from "@/components/case-table";
import { CaseFilterBar } from "@/components/case-filters";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const filters = parseFilters(await searchParams);
  const params = { q: filters.q, region: filters.region, estate: filters.estate, status: filters.status || undefined };

  if (user.role === "ASISTEN_KEBUN") {
    // Asisten Divisi melihat semua kasus divisinya; Asisten estate melihat laporannya sendiri.
    const mine = !user.division;
    const [stats, list] = await Promise.all([caseStats(user, { mine }), listCases(user, { ...filters, mine })]);
    const queue = stats.queue;
    return (
      <>
        <PageHeader
          title="Dashboard · Laporan Saya"
          subtitle={`Laporan yang dibuat sendiri · Estate ${user.estate?.code ?? "-"}`}
          right={<span>{user.name}</span>}
        />
        <div className="mb-5 flex flex-wrap gap-2">
          <span className={buttonClass("secondary", "cursor-default")}>Estate: {user.estate?.code}</span>
          <Link href="/kasus/baru" className={buttonClass("primary")}>Buat laporan baru</Link>
        </div>
        <QueueBanner count={queue} />
        <div className="mb-5 grid gap-4 sm:grid-cols-3">
          <StatCard label="Kasus Aktif" value={stats.active} hint="Laporan aktif yang dibuat sendiri" />
          <StatCard label="Selesai" value={stats.done} hint="Laporan saya yang sudah selesai" />
          <StatCard label="Total Laporan Saya" value={stats.total} hint={`${stats.active} aktif + ${stats.done} selesai · ${user.name}`} />
        </div>
        <Card>
          <CardHeader title="Daftar laporan" right={<span className="text-xs text-slate-500">{list.total} laporan</span>} />
          <CaseTable rows={list.rows} columns={["region", "estate", "pelapor", "tahap"]} />
          <Pagination {...list} total={list.total} shown={list.rows.length} basePath="/" params={params} />
        </Card>
      </>
    );
  }

  const [stats, list, options] = await Promise.all([caseStats(user), listCases(user, filters), filterOptions(user)]);
  const queue = stats.queue;

  if (user.role === "VENDOR") {
    return (
      <>
        <PageHeader title="Daftar GPS Dilaporkan" subtitle={`Vendor aktif: ${user.vendor?.name}. Pilih GPS yang dilaporkan untuk melihat detail pemeriksaan dan perbaikan.`} />
        <Scope text={`Hanya kasus diteruskan ke ${user.vendor?.name}`} note="Daftar ini bukan database seluruh aset GPS." />
        <QueueBanner count={queue} />
        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="GPS dilaporkan" value={stats.total} hint={`Sudah diteruskan ke ${user.vendor?.name}`} />
          <StatCard label="Dalam perbaikan" value={stats.atVendor} hint={`Sedang dikerjakan ${user.vendor?.name}`} />
          <StatCard label="Kembali ke OPTR" value={stats.vendor - stats.atVendor} hint="QC / pengiriman balik" />
          <StatCard label="Selesai" value={stats.done} hint="Kasus sudah ditutup" />
        </div>
        <Card className="mb-5 p-5">
          <CaseFilterBar basePath="/" filters={filters} regions={options.regions} estates={options.estates} show={{ region: true, status: true }} />
        </Card>
        <Card>
          <CardHeader title={`GPS diteruskan ke ${user.vendor?.name}`} right={<span className="text-xs text-slate-500">{list.total} GPS dilaporkan</span>} />
          <CaseTable rows={list.rows} columns={["region", "estate", "kerusakan", "tahap"]} emptyText="Belum ada GPS yang diteruskan." />
          <Pagination {...list} total={list.total} shown={list.rows.length} basePath="/" params={params} />
        </Card>
      </>
    );
  }

  const isOptr = user.role === "OPTR";
  return (
    <>
      <PageHeader
        title={`Dashboard — ${isOptr ? "OPTR" : (user.jabatan ?? "ROSIT")}`}
        subtitle={isOptr ? "Laporan seluruh pelapor dari semua region dan estate." : "Laporan seluruh pelapor dari semua estate di region penugasan."}
      />
      {isOptr ? (
        <Scope text="Cakupan: Semua region dan estate" note="OPTR dapat melihat seluruh laporan dan menyaring berdasarkan Region, Estate, atau Status." />
      ) : (
        <Scope text={`Region penugasan: ${options.regions.join(", ")}`} note={`Cakupan estate: ${options.estates.join(", ")}. Hanya laporan dalam region ini yang ditampilkan.`} />
      )}
      <QueueBanner count={queue} />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total laporan" value={stats.total} hint={isOptr ? "Seluruh region" : `Seluruh laporan di ${options.regions.join(", ")}`} />
        <StatCard label="Kasus aktif" value={stats.active} hint="Laporan belum selesai" />
        <StatCard label="Selesai" value={stats.done} hint="Laporan sudah ditutup" />
        <StatCard label="Diteruskan ke VENDOR" value={stats.vendor} hint={`Bagian dari ${stats.active} kasus aktif`} />
      </div>
      <Card className="mb-5 p-5">
        <CaseFilterBar basePath="/" filters={filters} regions={options.regions} estates={options.estates} show={{ region: isOptr || options.regions.length > 1, status: true }} />
      </Card>
      <Card>
        <CardHeader title="Daftar laporan" right={<span className="text-xs text-slate-500">{list.total} laporan</span>} />
        <CaseTable rows={list.rows} columns={["region", "estate", "pelapor", "tahap"]} />
        <Pagination {...list} total={list.total} shown={list.rows.length} basePath="/" params={params} />
      </Card>
    </>
  );
}

function Scope({ text, note }: { text: string; note: string }) {
  return (
    <div className="mb-5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs">
      <span className="font-semibold text-slate-900">{text}</span>
      <span className="ml-3 text-slate-500">{note}</span>
    </div>
  );
}

function QueueBanner({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Link href="/kasus?giliran=1" className="mb-5 block rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 hover:bg-brand-100">
      <span className="font-semibold">{count} kasus</span> menunggu tindakan Anda. Lihat daftar →
    </Link>
  );
}
