import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "./db";

/**
 * Origin yang boleh login. Selain BETTER_AUTH_URL: domain produksi dari Vercel
 * (VERCEL_PROJECT_PRODUCTION_URL, otomatis ikut bila domain diganti) dan daftar
 * tambahan BETTER_AUTH_TRUSTED_ORIGINS (dipisah koma).
 */
const trustedOrigins = [
  process.env.BETTER_AUTH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
  ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(","),
]
  .map((o) => o?.trim())
  .filter((o): o is string => !!o);

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    // Akun dibuat oleh OPTR / seed, bukan daftar sendiri.
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      role: { type: "string", input: false },
      jabatan: { type: "string", required: false, input: false },
      vendorId: { type: "string", required: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    // Simpan data sesi di cookie bertanda tangan 5 menit agar tidak query database tiap request.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  plugins: [nextCookies()],
});
