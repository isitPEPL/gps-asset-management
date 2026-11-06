import { requireUser } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";

export default async function Page() {
  await requireUser();
  return (
    <>
      <PageHeader title="Stok Backup" subtitle="Stok dan peminjaman GPS backup per region, kirim GPS ke estate, catat pengembalian." />
      <Card className="p-8 text-center text-sm text-slate-500">Halaman ini dikerjakan di Fase 2.</Card>
    </>
  );
}
