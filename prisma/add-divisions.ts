/**
 * Tambah Divisi + akun Asisten Divisi dari kolom Device.division (data GPS SSH).
 * AMAN: hanya menambah, tidak menghapus apa pun, boleh dijalankan berulang (idempoten).
 *
 *   npm run db:divisions
 *
 * Akun: asisten.[kode divisi]@demo.local — nama "Asisten Divisi BGDE1 – Estate BGDE (JAMBI 1)",
 * password = SEED_PASSWORD (default demo12345).
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD ?? "demo12345";
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

async function main() {
  const rows = await prisma.device.findMany({
    where: { division: { not: null }, userEstateId: { not: null } },
    select: { division: true, userEstate: { select: { id: true, code: true, region: { select: { code: true } } } } },
    distinct: ["division"],
  });
  const hash = await hashPassword(PASSWORD);
  let newDiv = 0, newUser = 0;
  for (const r of rows) {
    const code = r.division!.toUpperCase();
    const est = r.userEstate!;
    let div = await prisma.division.findUnique({ where: { code } });
    if (!div) {
      div = await prisma.division.create({ data: { code, name: `Divisi ${code}`, estateId: est.id } });
      newDiv++;
    }
    if (div.asistenId) continue;
    const email = `asisten.${slug(code)}@demo.local`;
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      const id = randomUUID();
      user = await prisma.user.create({
        data: { id, name: `Asisten Divisi ${code} – Estate ${est.code} (${est.region.code})`, email, emailVerified: true, role: "ASISTEN_KEBUN", jabatan: "Asisten Divisi" },
      });
      await prisma.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash } });
      newUser++;
    }
    await prisma.division.update({ where: { id: div.id }, data: { asistenId: user.id } });
  }
  console.log(`Divisi: ${rows.length} (baru ${newDiv}) · Akun Asisten Divisi baru: ${newUser}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
