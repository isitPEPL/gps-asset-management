"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { DEMO_ACCOUNTS, DEMO_MODE } from "@/lib/demo";
import { isRole } from "@/lib/roles";

export async function loginAction(_prev: { error?: string } | undefined, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  try {
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch {
    return { error: "Email atau password salah." };
  }
  redirect("/");
}

export async function logoutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

/** Hanya untuk mode demo: ganti ke akun demo role lain. */
export async function switchRoleAction(role: string) {
  if (!DEMO_MODE || !isRole(role)) return;
  const password = process.env.DEMO_PASSWORD ?? "demo12345";
  const h = await headers();
  await auth.api.signOut({ headers: h }).catch(() => undefined);
  await auth.api.signInEmail({ body: { email: DEMO_ACCOUNTS[role].email, password }, headers: h });
  redirect("/");
}
