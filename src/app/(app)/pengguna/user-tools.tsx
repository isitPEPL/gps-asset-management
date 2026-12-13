"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Label, Select } from "@/components/ui";
import { Modal } from "@/components/modal";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/roles";
import { createUserAction, resetPasswordAction, updateUserAction } from "./actions";

type EstateOpt = { id: string; code: string; region: string; taken: string | null; ktuTaken: string | null };
type RegionOpt = { id: string; code: string; holder: string | null };

export function AddUserButton({ estates, regions }: { estates: EstateOpt[]; regions: RegionOpt[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" className="no-print" onClick={() => setOpen(true)}>+ Tambah user</Button>
      {open && <AddUserModal estates={estates} regions={regions} onClose={() => setOpen(false)} />}
    </>
  );
}

function AddUserModal({ estates, regions, onClose }: { estates: EstateOpt[]; regions: RegionOpt[]; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [role, setRole] = useState<Role>("ASISTEN_KEBUN");
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const [error, setError] = useState("");

  function submit(fd: FormData) {
    const get = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      const res = await createUserAction({
        name: get("name"), email: get("email"), password: get("password"), role,
        jabatan: get("jabatan"), estateId: get("estateId") || undefined, regionIds,
      });
      if (!res.ok) return setError(res.error);
      toast.success(`Akun ${get("email")} dibuat.`);
      onClose();
      router.refresh();
    });
  }

  return (
    <Modal title="Tambah user" subtitle="Password awal diberikan ke user; bisa direset kapan saja." onClose={onClose}>
      <form action={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label required>Nama</Label><Input name="name" required /></div>
          <div><Label required>Email</Label><Input name="email" type="email" required /></div>
          <div><Label required>Password awal</Label><Input name="password" type="text" minLength={8} required placeholder="Minimal 8 karakter" /></div>
          <div>
            <Label required>Peran</Label>
            <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => <option key={r} value={r}>{r === "ROSIT" ? "ROSIT / REGMIS" : ROLE_LABEL[r]}</option>)}
            </Select>
          </div>
        </div>
        {(role === "ASISTEN_KEBUN" || role === "KTU") && (
          <div>
            <Label required>Estate</Label>
            <Select name="estateId" required defaultValue="">
              <option value="" disabled>Pilih estate</option>
              {estates.map((e) => {
                const holder = role === "KTU" ? e.ktuTaken : e.taken;
                return (
                  <option key={e.id} value={e.id} disabled={!!holder}>
                    {e.code} · {e.region}{holder ? ` (sudah dipegang ${holder})` : ""}
                  </option>
                );
              })}
            </Select>
            <p className="mt-1 text-xs text-slate-500">Satu estate hanya punya satu {ROLE_LABEL[role]}.</p>
          </div>
        )}
        {role === "ROSIT" && (
          <>
            <div>
              <Label required>Jabatan</Label>
              <Select name="jabatan" defaultValue="ROSIT">
                <option>ROSIT</option>
                <option>REGMIS</option>
              </Select>
            </div>
            <div>
              <Label required>Region yang dipegang</Label>
              <div className="space-y-1.5 rounded-md border border-slate-200 p-3 text-sm">
                {regions.map((r) => (
                  <label key={r.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="accent-brand-700"
                      checked={regionIds.includes(r.id)}
                      onChange={(e) => setRegionIds((ids) => (e.target.checked ? [...ids, r.id] : ids.filter((x) => x !== r.id)))}
                    />
                    {r.code}
                    {r.holder && <span className="text-xs text-amber-700">· saat ini {r.holder}, akan dipindahkan</span>}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-500">Satu region hanya dipegang satu ROSIT / REGMIS.</p>
            </div>
          </>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Buat akun"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function ResetPasswordButton({ userId, name }: { userId: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      className="font-medium text-brand-700 hover:underline disabled:opacity-50"
      disabled={pending}
      onClick={() => {
        const pw = window.prompt(`Password baru untuk ${name} (minimal 8 karakter):`);
        if (!pw) return;
        start(async () => {
          const res = await resetPasswordAction(userId, pw);
          if (res.ok) toast.success(`Password ${name} direset. Sesi lama dikeluarkan.`);
          else toast.error(res.error);
        });
      }}
    >
      Reset password
    </button>
  );
}

export function EditUserButton({ userId, name, email }: { userId: string; name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <>
      <button className="mr-3 font-medium text-brand-700 hover:underline" onClick={() => setOpen(true)}>Edit</button>
      {open && (
        <Modal title="Edit akun" subtitle="Ganti nama dan email akun (mis. akun placeholder → orang sebenarnya)." onClose={() => setOpen(false)}>
          <form
            action={(fd) =>
              start(async () => {
                const res = await updateUserAction(userId, { name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? "") });
                if (!res.ok) return setError(res.error);
                toast.success("Akun diperbarui.");
                setOpen(false);
                router.refresh();
              })
            }
            className="space-y-4 text-left"
          >
            <div><Label required>Nama</Label><Input name="name" defaultValue={name} required /></div>
            <div><Label required>Email (dipakai untuk login)</Label><Input name="email" type="email" defaultValue={email} required /></div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Simpan"}</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
