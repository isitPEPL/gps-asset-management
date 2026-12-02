"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { decideDeviceAction } from "./actions";

const OPTIONS = [
  { value: "STOK", label: "Masuk stok backup", variant: "primary" },
  { value: "AFKIR", label: "Afkir", variant: "secondary" },
  { value: "HILANG", label: "Hilang", variant: "danger" },
] as const;

/** OPTR memutuskan IMEI lama yang digantikan vendor. */
export function DecisionButtons({ deviceId, imei, onDone }: { deviceId: string; imei: string; onDone?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3">
      <p className="mb-2 text-xs text-amber-900">Unit ini sudah digantikan vendor. Tentukan nasib IMEI lama:</p>
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <Button
            key={o.value}
            type="button"
            variant={o.variant}
            className="px-2.5 py-1.5 text-xs"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`${o.label} untuk IMEI ${imei}?`)) return;
              start(async () => {
                const res = await decideDeviceAction(deviceId, o.value);
                if (res.ok) {
                  toast.success(`IMEI ${imei}: ${o.label}.`);
                  router.refresh();
                  onDone?.();
                } else toast.error(res.error);
              });
            }}
          >
            {o.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
