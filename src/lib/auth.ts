import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "./db";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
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
