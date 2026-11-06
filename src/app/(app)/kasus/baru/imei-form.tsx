"use client";

import { useActionState } from "react";
import { startCaseAction } from "../actions";
import { Button, Input, Label } from "@/components/ui";

export function ImeiForm() {
  const [state, action, pending] = useActionState(startCaseAction, undefined);
  return (
    <form action={action}>
      <Label htmlFor="imei">IMEI perangkat (15 digit)</Label>
      <div className="flex gap-2">
        <Input id="imei" name="imei" inputMode="numeric" maxLength={15} placeholder="861234567890101" required />
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Memeriksa..." : "Periksa IMEI"}
        </Button>
      </div>
      {state && !state.ok && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
