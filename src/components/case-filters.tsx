import Link from "next/link";
import type { CaseFilters } from "@/lib/case-queries";
import { STAGES, STAGE_LABEL } from "@/lib/workflow";
import { Button, Input, Select, buttonClass } from "./ui";

/** Form filter berbasis query string (GET) — tanpa JavaScript, URL bisa dibagikan. */
export function CaseFilterBar({
  basePath,
  filters,
  regions,
  estates,
  show,
}: {
  basePath: string;
  filters: CaseFilters;
  regions?: string[];
  estates: string[];
  show: { region?: boolean; stage?: boolean; status?: boolean; garansi?: boolean };
}) {
  return (
    <form method="get" action={basePath} className="space-y-3">
      <div>
        <p className="mb-1 text-xs font-medium text-slate-700">Cari kasus atau perangkat</p>
        <div className="flex gap-2">
          <Input name="q" defaultValue={filters.q} placeholder="Cari nomor kasus / IMEI / pemanen" />
          <Button type="submit">Cari</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {show.region && regions && (
          <Select name="region" defaultValue={filters.region ?? ""} className="w-auto">
            <option value="">Region: Semua</option>
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        )}
        <Select name="estate" defaultValue={filters.estate ?? ""} className="w-auto">
          <option value="">Estate: Semua</option>
          {estates.map((e) => <option key={e} value={e}>{e}</option>)}
        </Select>
        {show.stage && (
          <Select name="stage" defaultValue={filters.stage ?? ""} className="w-auto">
            <option value="">Tahap: Semua</option>
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </Select>
        )}
        {show.status && (
          <Select name="status" defaultValue={filters.status ?? ""} className="w-auto">
            <option value="">Status: Semua</option>
            <option value="aktif">Aktif</option>
            <option value="selesai">Selesai</option>
          </Select>
        )}
        {show.garansi && (
          <Select name="garansi" defaultValue={filters.garansi ?? ""} className="w-auto">
            <option value="">Garansi: Semua</option>
            <option value="COVER">Warranty</option>
            <option value="VOID">Void</option>
            <option value="NO_WARRANTY">No Warranty</option>
            <option value="BELUM">Belum dicek</option>
          </Select>
        )}
        <Button type="submit" variant="secondary">Terapkan</Button>
        <Link href={basePath} className={buttonClass("secondary")}>Atur ulang</Link>
      </div>
    </form>
  );
}
