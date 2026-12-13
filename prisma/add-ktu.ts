/**
 * Tambah akun KTU (Kepala Tata Usaha), satu per estate.
 * AMAN: hanya menambah, tidak menghapus apa pun, boleh dijalankan berulang (idempoten).
 *
 *   npm run db:ktu
 *
 * Akun: ktu.[kode estate]@demo.local, password = SEED_PASSWORD (default demo12345).
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD ?? "demo12345";
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

async function main() {
  const estates = await prisma.estate.findMany({ where: { ktuId: null }, include: { region: true }, orderBy: { code: "asc" } });
  const hash = await hashPassword(PASSWORD);
  let created = 0;
  for (const e of estates) {
    const email = `ktu.${slug(e.code)}@demo.local`;
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      const id = randomUUID();
      user = await prisma.user.create({ data: { id, name: `KTU Estate ${e.code} (${e.region.code})`, email, emailVerified: true, role: "KTU" } });
      await prisma.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash } });
      created++;
    }
    if (user.role !== "KTU") continue;
    await prisma.estate.update({ where: { id: e.id }, data: { ktuId: user.id } });
  }
  console.log(`Estate tanpa KTU: ${estates.length} · Akun KTU baru: ${created}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
