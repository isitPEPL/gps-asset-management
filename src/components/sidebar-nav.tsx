"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/roles";
import { cn } from "./ui";

const ITEMS: { href: string; label: string; roles?: Role[] }[] = [
  { href: "/", label: "Dashboard" },
  { href: "/kasus", label: "Daftar Kasus" },
  { href: "/kasus/baru", label: "Buat Laporan", roles: ["ASISTEN_KEBUN"] },
  { href: "/stok-backup", label: "Stok Backup", roles: ["ASISTEN_KEBUN", "ROSIT", "OPTR"] },
  { href: "/database-gps", label: "Database GPS" },
  { href: "/pengguna", label: "Kelola User", roles: ["OPTR"] },
];

export function SidebarNav({ role, horizontal }: { role: Role; horizontal?: boolean }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : href === "/kasus" ? pathname === "/kasus" || /^\/kasus\/(?!baru)/.test(pathname) : pathname.startsWith(href);

  return (
    <nav className={cn(horizontal ? "flex gap-1 overflow-x-auto" : "space-y-1")}>
      {ITEMS.filter((i) => !i.roles || i.roles.includes(role)).map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={cn(
            "block whitespace-nowrap rounded-md px-3 py-2 text-sm",
            isActive(i.href) ? "bg-brand-50 font-medium text-brand-700" : "text-slate-700 hover:bg-slate-50",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
