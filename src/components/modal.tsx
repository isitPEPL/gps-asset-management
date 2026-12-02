"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Card } from "./ui";

/**
 * Popup. Dirender lewat portal ke <body> agar tidak mewarisi gaya tabel (mis. rata kanan)
 * dan klik di dalamnya tidak memicu klik baris tabel. Tutup dengan tombol ×, klik latar, atau Esc.
 */
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide,
  extraWide,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  extraWide?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-12 text-left"
      role="dialog"
      aria-modal
      aria-label={title}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <Card className={`w-full ${extraWide ? "max-w-5xl" : wide ? "max-w-3xl" : "max-w-lg"} shadow-xl`}>
        <div className="flex items-start justify-between border-b border-t-4 border-b-slate-100 border-t-brand-700 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-50" onClick={onClose} aria-label="Tutup">
            ×
          </button>
        </div>
        <div className="p-5">{children}</div>
      </Card>
    </div>,
    document.body,
  );
}
