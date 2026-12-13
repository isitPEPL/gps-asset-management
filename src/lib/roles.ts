export const ROLES = ["ASISTEN_KEBUN", "KTU", "ROSIT", "OPTR", "VENDOR"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  ASISTEN_KEBUN: "Asisten Kebun",
  KTU: "KTU",
  ROSIT: "ROSIT",
  OPTR: "OPTR",
  VENDOR: "Vendor",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Label tampilan; ROSIT bisa berjabatan REGMIS. */
export function roleLabel(role: string, jabatan?: string | null): string {
  if (jabatan) return jabatan;
  return isRole(role) ? ROLE_LABEL[role] : role;
}
