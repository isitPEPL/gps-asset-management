import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { assignmentOptions, listUsers } from "@/lib/user-service";
import { roleLabel } from "@/lib/roles";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { AddUserButton, EditUserButton, ResetPasswordButton } from "./user-tools";

export default async function PenggunaPage() {
  const user = await requireUser();
  if (user.role !== "OPTR") redirect("/");
  const [users, opts] = await Promise.all([listUsers(), assignmentOptions()]);

  return (
    <>
      <PageHeader title="Kelola User" subtitle={`${users.length} akun · Asisten Kebun dan KTU per estate, ROSIT / REGMIS per region, OPTR, dan Vendor.`} right={<AddUserButton estates={opts.estates.map((e) => ({ id: e.id, code: e.code, region: e.region.code, taken: e.asisten?.name ?? null, ktuTaken: e.ktu?.name ?? null }))} regions={opts.regions.map((r) => ({ id: r.id, code: r.code, holder: r.rosit?.name ?? null }))} />} />
      <Card>
        <CardHeader title="Daftar akun" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                <th className="px-4 py-2.5">Nama / email</th>
                <th className="px-4 py-2.5">Peran</th>
                <th className="px-4 py-2.5">Wilayah</th>
                <th className="px-4 py-2.5 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-900">{u.name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">{roleLabel(u.role, u.jabatan)}</td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {u.role === "ASISTEN_KEBUN" ? (u.division ? `Divisi ${u.division.code} · ${u.division.estate.code} · ${u.division.estate.region.code}` : u.estate ? `${u.estate.code} · ${u.estate.region.code}` : "-")
                      : u.role === "KTU" ? (u.ktuEstate ? `${u.ktuEstate.code} · ${u.ktuEstate.region.code}` : "-")
                      : u.role === "ROSIT" ? (u.regions.map((r) => r.code).join(", ") || "-")
                      : u.role === "VENDOR" ? (u.vendor?.name ?? "-")
                      : "Semua region"}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <EditUserButton userId={u.id} name={u.name} email={u.email} />
                    <ResetPasswordButton userId={u.id} name={u.name} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
