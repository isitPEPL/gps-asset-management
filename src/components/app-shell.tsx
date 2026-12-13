"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Boxes, ChevronsLeft, ChevronsRight, ClipboardList, Cpu, FilePlus2, LayoutDashboard, LogOut, Menu, Users, X } from "lucide-react";
import { logoutAction } from "@/app/auth-actions";
import type { Role } from "@/lib/roles";
import { cn } from "./ui";

const NAV: { href: string; label: string; icon: typeof LayoutDashboard; roles?: Role[] }[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["ASISTEN_KEBUN", "ROSIT", "OPTR", "VENDOR"] },
  { href: "/kasus", label: "Daftar Kasus", icon: ClipboardList, roles: ["ASISTEN_KEBUN", "ROSIT", "OPTR", "VENDOR"] },
  { href: "/kasus/baru", label: "Buat Laporan", icon: FilePlus2, roles: ["ASISTEN_KEBUN"] },
  { href: "/stok-backup", label: "Stok Backup", icon: Boxes, roles: ["ASISTEN_KEBUN", "ROSIT", "OPTR"] },
  { href: "/database-gps", label: "Database GPS", icon: Cpu },
  { href: "/pengguna", label: "Kelola User", icon: Users, roles: ["OPTR"] },
];

const STORAGE_KEY = "optr.sidebar.collapsed";

/** Kerangka Advanced: sidebar merah (bisa diciutkan, jadi drawer di HP) + header. */
export function AppShell({
  role,
  userName,
  roleText,
  scope,
  headerRight,
  children,
}: {
  role: Role;
  userName: string;
  roleText: string;
  scope: { title: string; line1: string; line2: string };
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {}
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : href === "/kasus" ? pathname === "/kasus" || /^\/kasus\/(?!baru)/.test(pathname) : pathname.startsWith(href);
  const initials = userName.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "U";

  const sidebar = (mini: boolean) => (
    <div className="flex h-full flex-col bg-brand-700 text-white">
      <div className={cn("flex items-center gap-3 border-b border-white/15 px-4 py-5", mini && "justify-center px-2")}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-sm font-black text-brand-700">OP</span>
        {!mini && (
          <div className="min-w-0">
            <p className="text-sm font-extrabold uppercase leading-tight tracking-wide">OPTR GPS Asset</p>
            <p className="text-[11px] font-semibold uppercase leading-tight tracking-wide text-white/90">Management System</p>
            <p className="mt-0.5 text-[10px] text-white/70">PT SMART Tbk</p>
          </div>
        )}
      </div>
      <nav className="mt-4 flex-1 space-y-1 px-3">
        {NAV.filter((n) => !n.roles || n.roles.includes(role)).map((n) => {
          const active = isActive(n.href);
          const Icon = n.icon;
          return (
            <Link
              key={n.href}
              href={n.href}
              title={mini ? n.label : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                mini && "justify-center px-2",
                active ? "bg-white text-brand-700 shadow-sm" : "text-white/90 hover:bg-white/10",
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {!mini && n.label}
            </Link>
          );
        })}
      </nav>
      {!mini && (
        <div className="mx-4 mb-4 rounded-lg bg-white/10 px-3 py-2.5 text-xs">
          <p className="font-semibold tracking-wide text-white/70">{scope.title}</p>
          <p className="mt-0.5 font-semibold">{scope.line1}</p>
          {scope.line2 && <p className="mt-0.5 line-clamp-2 text-white/75">{scope.line2}</p>}
        </div>
      )}
      <form action={logoutAction} className={cn("border-t border-white/15 px-3 py-3", mini && "px-2")}>
        <button className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-white/90 hover:bg-white/10", mini && "justify-center px-2")} title="Keluar">
          <LogOut className="h-[18px] w-[18px]" />
          {!mini && "Keluar"}
        </button>
      </form>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar desktop */}
      <aside className={cn("no-print sticky top-0 hidden h-screen shrink-0 transition-[width] duration-200 md:block", collapsed ? "w-[76px]" : "w-64")}>
        {sidebar(collapsed)}
      </aside>

      {/* Drawer HP */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal aria-label="Menu">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 shadow-xl">
            {sidebar(false)}
            <button className="absolute right-2 top-2 rounded p-1 text-white/90 hover:bg-white/10" onClick={() => setMobileOpen(false)} aria-label="Tutup menu">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur md:px-6">
          <button className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Buka menu">
            <Menu className="h-5 w-5" />
          </button>
          <button className="hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 md:block" onClick={toggle} aria-label={collapsed ? "Lebarkan sidebar" : "Ciutkan sidebar"} title={collapsed ? "Lebarkan sidebar" : "Ciutkan sidebar"}>
            {collapsed ? <ChevronsRight className="h-5 w-5" /> : <ChevronsLeft className="h-5 w-5" />}
          </button>
          <p className="truncate text-sm font-semibold text-slate-800">GPS Asset Management System</p>
          <div className="ml-auto flex items-center gap-4">
            {headerRight}
            <div className="hidden items-center gap-2 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">{initials}</span>
              <span className="leading-tight">
                <span className="block max-w-[180px] truncate text-xs font-semibold text-slate-800">{userName}</span>
                <span className="block text-[11px] text-slate-500">{roleText}</span>
              </span>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8">{children}</main>
        <footer className="no-print px-8 pb-6 text-xs text-slate-400">OPTR GPS Asset Management System · PT SMART Tbk. Nama pemanen disamarkan.</footer>
      </div>
    </div>
  );
}
