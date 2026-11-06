"use client";

import { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { toast } from "sonner";
import { requestUploadAction } from "@/app/(app)/kasus/actions";
import type { AttachmentInput } from "@/lib/stage-forms";
import { Button } from "./ui";

/** Upload foto/dokumen langsung ke storage. Foto dikompres di browser (maks ~1 MB) agar kuota hemat. */
export function FileUploader({
  caseId,
  value,
  onChange,
  accept = "image/jpeg,image/png,application/pdf",
  buttonLabel = "Tambah foto",
  hint = "JPG / PNG / PDF · Maks. 5 MB per file",
  disabled,
}: {
  caseId: string;
  value: AttachmentInput[];
  onChange: (next: AttachmentInput[]) => void;
  accept?: string;
  buttonLabel?: string;
  hint?: string;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const added: AttachmentInput[] = [];
    try {
      for (const original of Array.from(files)) {
        let file: File = original;
        if (file.type.startsWith("image/")) {
          file = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1600, useWebWorker: true });
        }
        const res = await requestUploadAction(caseId, { name: original.name, mime: file.type, size: file.size });
        if (!res.ok) {
          toast.error(`${original.name}: ${res.error}`);
          continue;
        }
        const put = await fetch(res.signedUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
        if (!put.ok) {
          toast.error(`${original.name}: upload gagal.`);
          continue;
        }
        added.push({ path: res.path, name: original.name, mime: file.type, size: file.size });
      }
      if (added.length) onChange([...value, ...added]);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 rounded-md border border-slate-300 px-3 py-2.5">
        <p className="min-w-0 truncate text-sm text-slate-700">
          {value.length === 0 ? <span className="text-slate-400">Belum ada file terlampir</span> : `${value.length} file terlampir · ${value.map((v) => v.name).join(" · ")}`}
        </p>
        <Button type="button" variant="secondary" disabled={busy || disabled} onClick={() => input.current?.click()}>
          {busy ? "Mengunggah..." : buttonLabel}
        </Button>
        <input ref={input} type="file" multiple accept={accept} className="hidden" onChange={(e) => handle(e.target.files)} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
        <span>{hint}</span>
        {value.map((v) => (
          <button key={v.path} type="button" className="text-red-600 hover:underline" onClick={() => onChange(value.filter((x) => x.path !== v.path))}>
            hapus {v.name}
          </button>
        ))}
      </div>
    </div>
  );
}
