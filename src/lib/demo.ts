import type { Role } from "./roles";

/** Mode demo: menampilkan tombol "Tampilan peran" untuk ganti akun cepat. Matikan untuk pemakaian sungguhan. */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const DEMO_ACCOUNTS: Record<Role, { email: string; label: string }> = {
  ASISTEN_KEBUN: { email: "asisten.sbne@demo.local", label: "Asisten Kebun" },
  ROSIT: { email: "rosit@demo.local", label: "ROSIT" },
  OPTR: { email: "optr@demo.local", label: "OPTR" },
  VENDOR: { email: "vendor@demo.local", label: "Vendor" },
};
