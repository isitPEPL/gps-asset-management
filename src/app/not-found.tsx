import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-sm text-center">
        <p className="text-4xl font-bold text-slate-300">404</p>
        <h1 className="mt-2 text-lg font-semibold text-slate-900">Halaman tidak ditemukan</h1>
        <p className="mt-1 text-sm text-slate-500">Data tidak ada, atau bukan bagian dari wilayah / peran Anda.</p>
        <Link href="/" className={buttonClass("primary", "mt-5")}>Kembali ke dashboard</Link>
      </div>
    </main>
  );
}
