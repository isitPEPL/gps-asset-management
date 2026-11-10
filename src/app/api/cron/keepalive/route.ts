import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Dipanggil Vercel Cron sekali sehari (lihat vercel.json) agar project Supabase
 * gratis tidak di-pause setelah 7 hari tanpa aktivitas.
 * Vercel mengirim header `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response("CRON_SECRET belum di-set", { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  await prisma.$queryRaw`SELECT 1`;
  return Response.json({ ok: true, at: new Date().toISOString() });
}
