import Link from "next/link";
import { requireUser } from "@/lib/session";
import { caseStats, filterOptions, listCases, parseFilters } from "@/lib/case-queries";
import { Card, CardHeader, PageHeader, buttonClass } from "@/components/ui";
import { CaseTable, Pagination } from "@/components/case-table";
import { CaseFilterBar } from "@/components/case-filters";

export default async function DaftarKasusPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const filters = parseFilters(await searchParams);
  const [list, stats, options] = await Promise.all([listCases(user, filters), caseStats(user), filterOptions(user)]);
  const params = {
    q: filters.q, region: filters.region, estate: filters.estate, stage: filters.stage,
    garansi: filters.garansi, giliran: filters.giliran ? "1" : undefined,
  };

  return (
    <>
      <PageHeader
        title="Daftar Kasus"
        subtitle={`${stats.total} kasus tercatat · ${stats.active} aktif · ${stats.done} selesai`}
        right={user.role === "ASISTEN_KEBUN" ? <Link href="/kasus/baru" className={buttonClass("primary")}>+ Buat laporan</Link> : undefined}
      />
      <Card className="mb-5 p-5">
        <CaseFilterBar
          basePath="/kasus"
          filters={filters}
          regions={options.regions}
          estates={options.estates}
          show={{ region: options.regions.length > 1, stage: true, garansi: true }}
        />
        <div className="mt-3 flex gap-2 text-xs">
          <Link href="/kasus" className={!filters.giliran ? "font-semibold text-brand-700" : "text-slate-500 hover:underline"}>Semua kasus</Link>
          <span className="text-slate-300">|</span>
          <Link href="/kasus?giliran=1" className={filters.giliran ? "font-semibold text-brand-700" : "text-slate-500 hover:underline"}>Menunggu tindakan saya</Link>
        </div>
      </Card>
      <Card>
        <CardHeader title={filters.giliran ? "Menunggu tindakan saya" : "Semua kasus"} right={<span className="text-xs text-slate-500">Urutan: pembaruan terbaru</span>} />
        <CaseTable rows={list.rows} columns={["estate", "kerusakan", "garansi", "tahap"]} emptyText="Tidak ada kasus yang cocok dengan filter." />
        <Pagination {...list} total={list.total} shown={list.rows.length} basePath="/kasus" params={params} />
      </Card>
    </>
  );
}
