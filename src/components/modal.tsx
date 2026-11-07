"use client";

import { Card } from "./ui";

export function Modal({ title, subtitle, onClose, children, wide }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-16" role="dialog" aria-modal aria-label={title}>
      <Card className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} shadow-xl`}>
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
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
    </div>
  );
}
