import type { Role } from "./roles";

/** Mode demo: menampilkan tombol "Tampilan peran" untuk ganti akun cepat. Matikan untuk pemakaian sungguhan. */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const DEMO_ACCOUNTS: Record<Role, { email: string; label: string }> = {
  ASISTEN_KEBUN: { email: "asisten.smse@demo.local", label: "Asisten Kebun" },
  KTU: { email: "ktu.smse@demo.local", label: "KTU" },
  ROSIT: { email: "rosit.sumsel1@demo.local", label: "ROSIT" },
  OPTR: { email: "optr@demo.local", label: "OPTR" },
  VENDOR: { email: "vendor@demo.local", label: "Vendor" },
};
