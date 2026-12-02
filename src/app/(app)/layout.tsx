import { requireUser, scopeLabel } from "@/lib/session";
import { DEMO_MODE } from "@/lib/demo";
import { roleLabel } from "@/lib/roles";
import { AppShell } from "@/components/app-shell";
import { RoleSwitcher } from "@/components/role-switcher";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell
      role={user.role}
      userName={user.name}
      roleText={roleLabel(user.role, user.jabatan)}
      scope={scopeLabel(user)}
      headerRight={DEMO_MODE ? <RoleSwitcher current={user.role} /> : undefined}
    >
      {children}
    </AppShell>
  );
}
