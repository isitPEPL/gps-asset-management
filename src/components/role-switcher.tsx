"use client";

import { useTransition } from "react";
import { switchRoleAction } from "@/app/auth-actions";
import { DEMO_ACCOUNTS } from "@/lib/demo";
import { ROLES, type Role } from "@/lib/roles";
import { cn } from "./ui";

export function RoleSwitcher({ current }: { current: Role }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-slate-400 sm:inline">Tampilan peran (demo)</span>
      <div className="flex rounded-md border border-slate-200 p-0.5">
        {ROLES.map((r) => (
          <button
            key={r}
            disabled={pending}
            onClick={() => start(() => switchRoleAction(r))}
            className={cn(
              "rounded px-2.5 py-1 text-xs",
              r === current ? "border border-brand-600 bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-50",
            )}
          >
            {DEMO_ACCOUNTS[r].label}
          </button>
        ))}
      </div>
    </div>
  );
}
