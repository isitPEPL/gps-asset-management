"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, RotateCcw } from "lucide-react";
import { cn } from "./ui";

type Opt = { psm: string[]; regions: { code: string; psm: string | null; estates: { code: string; divisions: string[] }[] }[] };
type F = { psm?: string; region?: string; estate?: string; division?: string; periode: string };

/** Filter global dashboard: PSM → Region → Estate → Divisi (saling menyaring) + Periode. Disimpan di URL. */
export function DashFilters({ options, value, periodes }: { options: Opt; value: F; periodes: readonly { value: string; label: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();

  const regions = options.regions.filter((r) => !value.psm || r.psm === value.psm);
  const estates = regions.filter((r) => !value.region || r.code === value.region).flatMap((r) => r.estates);
  const divisions = estates.filter((e) => !value.estate || e.code === value.estate).flatMap((e) => e.divisions);

  function go(next: Partial<F>) {
    const merged = { ...value, ...next };
    // Reset turunan bila induk berubah
    if ("psm" in next) { merged.region = undefined; merged.estate = undefined; merged.division = undefined; }
    if ("region" in next) { merged.estate = undefined; merged.division = undefined; }
    if ("estate" in next) merged.division = undefined;
    const sp = new URLSearchParams();
    if (merged.psm) sp.set("psm", merged.psm);
    if (merged.region) sp.set("region", merged.region);
    if (merged.estate) sp.set("estate", merged.estate);
    if (merged.division) sp.set("divisi", merged.division);
    if (merged.periode && merged.periode !== "all") sp.set("periode", merged.periode);
    start(() => router.push(`${path}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  }

  const sel = "rounded-md border border-slate-300 bg-white py-1.5 pl-2.5 pr-7 text-sm text-slate-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100";
  const active = value.psm || value.region || value.estate || value.division || value.periode !== "all";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.psm.length > 1 && (
        <select aria-label="PSM" className={sel} value={value.psm ?? ""} onChange={(e) => go({ psm: e.target.value || undefined })}>
          <option value="">Semua PSM</option>
          {options.psm.map((p) => <option key={p} value={p}>PSM {p}</option>)}
        </select>
      )}
      {regions.length > 1 && (
        <select aria-label="Region" className={sel} value={value.region ?? ""} onChange={(e) => go({ region: e.target.value || undefined })}>
          <option value="">Semua region</option>
          {regions.map((r) => <option key={r.code} value={r.code}>{r.code}</option>)}
        </select>
      )}
      {estates.length > 1 && (
        <select aria-label="Estate" className={sel} value={value.estate ?? ""} onChange={(e) => go({ estate: e.target.value || undefined })}>
          <option value="">Semua estate</option>
          {estates.map((e) => <option key={e.code} value={e.code}>{e.code}</option>)}
        </select>
      )}
      {divisions.length > 1 && (
        <select aria-label="Divisi" className={sel} value={value.division ?? ""} onChange={(e) => go({ division: e.target.value || undefined })}>
          <option value="">Semua divisi</option>
          {divisions.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      )}
      <select aria-label="Periode" className={sel} value={value.periode} onChange={(e) => go({ periode: e.target.value })}>
        {periodes.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      </select>
      {active && (
        <button type="button" onClick={() => start(() => router.push(path, { scroll: false }))} className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100")}>
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      )}
      {pending && <Loader2 className="h-4 w-4 animate-spin text-brand-700" aria-label="Memuat" />}
    </div>
  );
}
