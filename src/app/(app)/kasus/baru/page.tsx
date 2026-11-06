import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { ImeiForm } from "./imei-form";

export default async function BuatLaporanPage() {
  const user = await requireUser();
  if (user.role !== "ASISTEN_KEBUN") redirect("/kasus");
  return (
    <>
      <PageHeader title="Pengecekan Awal" subtitle="Langkah awal di estate sebelum membuat berita acara." />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader title="Cari perangkat" subtitle={`Perangkat harus terdaftar di estate ${user.estate?.code}.`} />
          <div className="p-5">
            <ImeiForm />
          </div>
        </Card>
        <Card className="h-fit p-5 text-sm text-slate-600">
          <p className="font-semibold text-slate-900">Alur pengecekan awal</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            <li>Masukkan IMEI 15 digit lalu Periksa IMEI.</li>
            <li>Lakukan checklist pengecekan di estate.</li>
            <li><b>Masalah teratasi</b>: kasus ditutup di estate.</li>
            <li><b>Belum teratasi</b>: lengkapi Berita Acara lalu kirim ke ROSIT.</li>
          </ol>
        </Card>
      </div>
    </>
  );
}
