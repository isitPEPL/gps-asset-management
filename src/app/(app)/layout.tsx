import { requireUser, scopeLabel } from "@/lib/session";
import { DEMO_MODE } from "@/lib/demo";
import { roleLabel } from "@/lib/roles";
import { SidebarNav } from "@/components/sidebar-nav";
import { RoleSwitcher } from "@/components/role-switcher";
import { logoutAction } from "../auth-actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const scope = scopeLabel(user);

  return (
    <div className="flex min-h-screen">
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-5 md:flex">
        <div className="mb-6 px-2">
          <p className="text-lg font-bold text-brand-700">OPTR</p>
          <p className="text-xs text-slate-500">Pemeliharaan GPS pekerja</p>
          <p className="mt-1 text-[11px] font-semibold tracking-wide text-ink-700">PT SMART Tbk</p>
        </div>
        <SidebarNav role={user.role} />
        <div className="mt-6 px-2 text-xs">
          <p className="font-semibold tracking-wide text-slate-500">{scope.title}</p>
          <p className="mt-1 font-medium text-slate-900">{scope.line1}</p>
          <p className="mt-0.5 text-slate-500">{scope.line2}</p>
        </div>
        <div className="mt-auto border-t border-slate-100 px-2 pt-4 text-xs">
          <p className="font-medium text-slate-900">{user.name}</p>
          <p className="text-slate-500">{roleLabel(user.role, user.jabatan)}</p>
          <form action={logoutAction}>
            <button className="mt-2 text-brand-700 hover:underline">Keluar</button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex items-center justify-between gap-4 border-b border-t-4 border-b-slate-200 border-t-brand-700 bg-white px-6 py-3">
          <p className="text-sm font-semibold text-slate-900">GPS Worker Tracker Maintenance</p>
          <div className="flex items-center gap-4">
            {DEMO_MODE && <RoleSwitcher current={user.role} />}
            <form action={logoutAction} className="md:hidden">
              <button className="text-xs text-brand-700">Keluar</button>
            </form>
          </div>
        </header>
        <div className="no-print border-b border-slate-200 bg-white px-4 py-2 md:hidden">
          <SidebarNav role={user.role} horizontal />
        </div>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8">{children}</main>
        <footer className="no-print px-8 pb-6 text-xs text-slate-400">OPTR · PT SMART Tbk · GPS Worker Tracker Maintenance. Nama pemanen disamarkan.</footer>
      </div>
    </div>
  );
}
