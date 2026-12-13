import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { backupOverview } from "@/lib/device-queries";
import { Card, CardHeader, EmptyState, PageHeader, buttonClass, cn } from "@/components/ui";

/** Daftar GPS tersedia di stok ROSIT, bisa disaring per region. */
export default async function StokRositPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  if (user.role === "VENDOR" || user.role === "KTU") redirect("/");
  if (user.role === "ASISTEN_KEBUN") redirect("/stok-backup");
  const sp = await searchParams;
  const data = await backupOverview(user, {});
  const selected = data.perRegion.find((r) => r.code === sp.region);
  const codes = new Map(data.perRegion.map((r) => [r.id, r.code]));
  const units = data.rositStock.filter((u) => !selected || u.backupRegionId === selected.id);
  const chip = (active: boolean) => cn("rounded-full border px-3 py-1 text-xs font-medium", active ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-brand-600");

  return (
    <>
      <PageHeader
        title="Stok ROSIT (Region)"
        subtitle="GPS yang tersedia untuk mengisi ulang backup estate."
        right={<Link href="/stok-backup" className={buttonClass("secondary")}>← Kembali ke Stok Backup</Link>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/stok-backup/rosit" className={chip(!selected)}>Semua region · {data.rositStock.length}</Link>
        {data.perRegion.map((r) => (
          <Link key={r.id} href={`/stok-backup/rosit?region=${encodeURIComponent(r.code)}`} className={chip(selected?.id === r.id)}>
            {r.code} · {r.stock}
          </Link>
        ))}
      </div>
      <Card>
        <CardHeader title={selected ? `Stok ROSIT ${selected.code}` : "Semua stok ROSIT"} subtitle={`${units.length} GPS tersedia`} />
        {units.length === 0 ? (
          <EmptyState>Belum ada GPS tersedia di stok ROSIT.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                  <th className="w-14 px-4 py-2.5">No</th>
                  <th className="px-4 py-2.5">Region</th>
                  <th className="px-4 py-2.5">No. IMEI</th>
                  <th className="px-4 py-2.5">Kode</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u, i) => (
                  <tr key={u.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-2.5 text-slate-500">{i + 1}</td>
                    <td className="px-4 py-2.5 text-slate-700">{codes.get(u.backupRegionId ?? "") ?? "-"}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{u.imei}</td>
                    <td className="px-4 py-2.5 text-slate-700">{u.backupCode ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
