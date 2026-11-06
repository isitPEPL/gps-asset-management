"use client";

import { Button } from "./ui";

/** Cetak halaman (browser bisa "Save as PDF"). Versi PDF khusus dibuat di Fase 3. */
export function PrintButton({ label = "Print laporan" }: { label?: string }) {
  return (
    <Button type="button" variant="secondary" className="no-print" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
