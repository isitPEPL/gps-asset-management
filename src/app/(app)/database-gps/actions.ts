"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { createDevice, decideReplacedDevice, importDevices, updateDevice, type DeviceEditInput, type NewDeviceInput } from "@/lib/device-service";
import { WorkflowError } from "@/lib/workflow";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof WorkflowError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan. Coba lagi." };
}

export async function createDeviceAction(input: NewDeviceInput): Promise<Result> {
  try {
    await createDevice(await requireUser(), input);
    revalidatePath("/database-gps");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function importDevicesAction(csv: string): Promise<Result<{ created: number; errors: string[] }>> {
  try {
    const r = await importDevices(await requireUser(), csv);
    revalidatePath("/database-gps");
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}

export async function decideDeviceAction(deviceId: string, decision: "STOK" | "AFKIR" | "HILANG"): Promise<Result> {
  try {
    await decideReplacedDevice(await requireUser(), deviceId, decision);
    revalidatePath("/database-gps");
    revalidatePath("/stok-backup");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateDeviceAction(deviceId: string, input: DeviceEditInput): Promise<Result> {
  try {
    await updateDevice(await requireUser(), deviceId, input);
    revalidatePath("/database-gps");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
