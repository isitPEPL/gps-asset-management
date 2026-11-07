"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, X } from "lucide-react";
import { cn } from "@/components/ui";

const PANEL_ID = "riwayat";

/**
 * Scroll halus ke elemen. Cadangan: bila browser mengabaikan smooth scroll
 * (atau pengguna memilih "kurangi animasi"), langsung lompat.
 */
function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const before = window.scrollY;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  if (reduce) return;
  setTimeout(() => {
    const top = el.getBoundingClientRect().top;
    if (window.scrollY === before && Math.abs(top) > 40) el.scrollIntoView({ block: "start" });
  }, 400);
}

function scrollToPanel() {
  scrollToId(PANEL_ID);
}

/** Menyimpan IMEI yang sedang dimuat agar baris bisa menampilkan "Memuat…". */
const LoadingCtx = createContext<{ loading: string | null; select: (imei: string, href: string) => void }>({
  loading: null,
  select: () => {},
});

export function DeviceSelectionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<string | null>(null);

  const select = (imei: string, href: string) => {
    setTarget(imei);
    start(() => router.push(href, { scroll: false }));
  };

  return <LoadingCtx.Provider value={{ loading: pending ? target : null, select }}>{children}</LoadingCtx.Provider>;
}

/** Baris tabel yang bisa diklik di mana saja untuk membuka riwayat IMEI. */
export function SelectableRow({ imei, href, selected, children }: { imei: string; href: string; selected: boolean; children: React.ReactNode }) {
  const { select } = useContext(LoadingCtx);
  return (
    <tr
      onClick={() => (selected ? scrollToPanel() : select(imei, href))}
      className={cn(
        "group cursor-pointer border-b border-l-4 border-b-slate-100 last:border-b-0 transition-colors",
        selected ? "border-l-blue-600 bg-blue-50/80" : "border-l-transparent hover:bg-slate-50",
      )}
      aria-selected={selected}
    >
      {children}
    </tr>
  );
}

/** Kolom tindakan: "Lihat riwayat" → "Memuat…" → "Dipilih ↓". */
export function RiwayatCell({ imei, selected }: { imei: string; selected: boolean }) {
  const { loading } = useContext(LoadingCtx);
  if (loading === imei) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat…
      </span>
    );
  }
  if (selected) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-700 px-2.5 py-1 text-xs font-medium text-white">
        Dipilih <ArrowDown className="h-3.5 w-3.5" />
      </span>
    );
  }
  return <span className="font-medium text-blue-700 group-hover:underline">Lihat riwayat</span>;
}

/** Ditaruh di dalam panel riwayat: scroll otomatis setiap kali IMEI terpilih berubah. */
export function ScrollToPanelOnChange({ imei }: { imei: string }) {
  const first = useRef(true);
  useEffect(() => {
    // Saat halaman dibuka langsung dari URL (?imei=...) juga ikut scroll.
    const t = setTimeout(scrollToPanel, first.current ? 150 : 50);
    first.current = false;
    return () => clearTimeout(t);
  }, [imei]);
  return null;
}

/** Tombol kembali ke daftar & tutup panel. */
export function PanelNav({ closeHref }: { closeHref: string }) {
  const router = useRouter();
  return (
    <div className="mb-3 flex items-center justify-between">
      <button
        type="button"
        onClick={() => scrollToId("daftar-perangkat")}
        className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline"
      >
        <ArrowUp className="h-4 w-4" /> Kembali ke daftar
      </button>
      <button
        type="button"
        onClick={() => router.push(closeHref, { scroll: false })}
        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
      >
        <X className="h-3.5 w-3.5" /> Tutup
      </button>
    </div>
  );
}
