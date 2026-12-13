import "server-only";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "./db";
import { isRole, type Role } from "./roles";
import type { CurrentUser } from "./session";
import { WorkflowError } from "./workflow";

function requireOptr(actor: CurrentUser) {
  if (actor.role !== "OPTR") throw new WorkflowError("Hanya OPTR yang dapat mengelola user.");
}

export async function listUsers() {
  return prisma.user.findMany({
    include: { estate: { include: { region: true } }, ktuEstate: { include: { region: true } }, division: { include: { estate: { include: { region: true } } } }, regions: { orderBy: { code: "asc" } }, vendor: true },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}

export async function assignmentOptions() {
  const [estates, regions, vendors] = await Promise.all([
    prisma.estate.findMany({ include: { asisten: true, ktu: true, region: true }, orderBy: { code: "asc" } }),
    prisma.region.findMany({ include: { rosit: true }, orderBy: { code: "asc" } }),
    prisma.vendor.findMany({ orderBy: { name: "asc" } }),
  ]);
  return { estates, regions, vendors };
}

export type NewUserInput = {
  name: string;
  email: string;
  password: string;
  role: Role;
  jabatan?: string;
  estateId?: string;
  regionIds?: string[];
};

export async function createUser(actor: CurrentUser, input: NewUserInput) {
  requireOptr(actor);
  const email = input.email.trim().toLowerCase();
  if (!input.name.trim()) throw new WorkflowError("Nama wajib diisi.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new WorkflowError("Format email tidak valid.");
  if (input.password.length < 8) throw new WorkflowError("Password minimal 8 karakter.");
  if (!isRole(input.role)) throw new WorkflowError("Role tidak valid.");
  if (await prisma.user.findUnique({ where: { email } })) throw new WorkflowError("Email sudah terdaftar.");

  if (input.role === "ASISTEN_KEBUN") {
    if (!input.estateId) throw new WorkflowError("Pilih estate untuk Asisten Kebun.");
    const est = await prisma.estate.findUnique({ where: { id: input.estateId }, include: { asisten: true } });
    if (!est) throw new WorkflowError("Estate tidak ditemukan.");
    if (est.asisten) throw new WorkflowError(`Estate ${est.code} sudah punya Asisten Kebun (${est.asisten.name}). Satu estate hanya satu asisten.`);
  }
  if (input.role === "KTU") {
    if (!input.estateId) throw new WorkflowError("Pilih estate untuk KTU.");
    const est = await prisma.estate.findUnique({ where: { id: input.estateId }, include: { ktu: true } });
    if (!est) throw new WorkflowError("Estate tidak ditemukan.");
    if (est.ktu) throw new WorkflowError(`Estate ${est.code} sudah punya KTU (${est.ktu.name}). Satu estate hanya satu KTU.`);
  }
  if (input.role === "ROSIT" && !input.regionIds?.length) throw new WorkflowError("Pilih minimal satu region untuk ROSIT / REGMIS.");

  const id = randomUUID();
  const vendor = input.role === "VENDOR" ? await prisma.vendor.findFirst() : null;
  const hash = await hashPassword(input.password);

  await prisma.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id, name: input.name.trim(), email, emailVerified: true, role: input.role,
        jabatan: input.role === "ROSIT" ? (input.jabatan === "REGMIS" ? "REGMIS" : "ROSIT") : null,
        vendorId: vendor?.id ?? null,
      },
    });
    await tx.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash } });
    if (input.role === "ASISTEN_KEBUN") await tx.estate.update({ where: { id: input.estateId }, data: { asistenId: id } });
    if (input.role === "KTU") await tx.estate.update({ where: { id: input.estateId }, data: { ktuId: id } });
    // 1 region = 1 ROSIT: memilih region di sini memindahkan region dari pemegang sebelumnya.
    if (input.role === "ROSIT") await tx.region.updateMany({ where: { id: { in: input.regionIds } }, data: { rositId: id } });
  });
}

export async function resetPassword(actor: CurrentUser, userId: string, password: string) {
  requireOptr(actor);
  if (password.length < 8) throw new WorkflowError("Password minimal 8 karakter.");
  const acc = await prisma.account.findFirst({ where: { userId, providerId: "credential" } });
  if (!acc) throw new WorkflowError("Akun tidak ditemukan.");
  await prisma.account.update({ where: { id: acc.id }, data: { password: await hashPassword(password) } });
  await prisma.session.deleteMany({ where: { userId } });
}

/** OPTR mengganti nama / email akun (mis. akun placeholder diganti orang sebenarnya). */
export async function updateUser(actor: CurrentUser, userId: string, input: { name: string; email: string }) {
  requireOptr(actor);
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) throw new WorkflowError("Nama wajib diisi.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new WorkflowError("Format email tidak valid.");
  const other = await prisma.user.findUnique({ where: { email } });
  if (other && other.id !== userId) throw new WorkflowError("Email sudah dipakai akun lain.");
  await prisma.user.update({ where: { id: userId }, data: { name, email } });
}
