import { requireUser } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";

export default async function Page() {
  await requireUser();
  return (
    <>
      <PageHeader title="Database GPS" subtitle="Daftar perangkat per IMEI, riwayat perangkat, tambah & import perangkat." />
      <Card className="p-8 text-center text-sm text-slate-500">Halaman ini dikerjakan di Fase 2.</Card>
    </>
  );
}
