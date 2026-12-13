"use client";

import { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { toast } from "sonner";
import { requestUploadAction } from "@/app/(app)/kasus/actions";
import type { AttachmentInput } from "@/lib/stage-forms";
import { Button } from "./ui";

/** Sebagian komputer tidak mengisi tipe file Word; tentukan dari ekstensinya. */
const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** Upload foto/dokumen langsung ke storage. Foto dikompres di browser (maks ~1 MB) agar kuota hemat. */
export function FileUploader({
  caseId,
  value,
  onChange,
  accept = "image/jpeg,image/png,application/pdf",
  buttonLabel = "Tambah foto",
  hint = "JPG / PNG / PDF · Maks. 5 MB per file",
  disabled,
  multiple = true,
}: {
  caseId: string;
  value: AttachmentInput[];
  onChange: (next: AttachmentInput[]) => void;
  accept?: string;
  buttonLabel?: string;
  hint?: string;
  disabled?: boolean;
  multiple?: boolean;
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
        const mime = file.type || MIME_BY_EXT[original.name.split(".").pop()?.toLowerCase() ?? ""] || "";
        const res = await requestUploadAction(caseId, { name: original.name, mime, size: file.size });
        if (!res.ok) {
          toast.error(`${original.name}: ${res.error}`);
          continue;
        }
        const put = await fetch(res.signedUrl, { method: "PUT", body: file, headers: { "Content-Type": mime } });
        if (!put.ok) {
          toast.error(`${original.name}: upload gagal.`);
          continue;
        }
        added.push({ path: res.path, name: original.name, mime, size: file.size });
      }
      if (added.length) onChange(multiple ? [...value, ...added] : added.slice(-1));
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
        <input ref={input} type="file" multiple={multiple} accept={accept} className="hidden" onChange={(e) => handle(e.target.files)} />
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
