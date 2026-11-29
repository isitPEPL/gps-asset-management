"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { createUser, resetPassword, updateUser, type NewUserInput } from "@/lib/user-service";
import { WorkflowError } from "@/lib/workflow";

type Result = { ok: true } | { ok: false; error: string };

function fail(e: unknown): Result {
  if (e instanceof WorkflowError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan. Coba lagi." };
}

export async function createUserAction(input: NewUserInput): Promise<Result> {
  try {
    await createUser(await requireUser(), input);
    revalidatePath("/pengguna");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function resetPasswordAction(userId: string, password: string): Promise<Result> {
  try {
    await resetPassword(await requireUser(), userId, password);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateUserAction(userId: string, input: { name: string; email: string }): Promise<Result> {
  try {
    await updateUser(await requireUser(), userId, input);
    revalidatePath("/pengguna");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
