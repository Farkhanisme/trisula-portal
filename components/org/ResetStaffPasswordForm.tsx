"use client";

import { useActionState } from "react";
import {
  resetStaffPasswordAction,
  type ResetStaffPasswordState,
} from "@/actions/staff";
import { Alert, buttonClasses } from "@/components/ui";

export function ResetStaffPasswordForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<
    ResetStaffPasswordState,
    FormData
  >(resetStaffPasswordAction, null);

  return (
    <div className="space-y-2">
      <form action={action}>
        <input name="user_id" type="hidden" value={userId} />
        <button
          className={buttonClasses({ variant: "secondary", size: "sm" })}
          disabled={pending}
          type="submit"
        >
          {pending ? "Mereset…" : "Reset password"}
        </button>
      </form>

      {state?.temporaryPassword ? (
        <Alert tone="warning">
          Password sementara:{" "}
          <code className="font-mono text-sm">{state.temporaryPassword}</code>.
          Tampil sekali; staf wajib menggantinya saat login.
        </Alert>
      ) : null}

      {state?.error ? <p className="text-xs text-danger-foreground">{state.error}</p> : null}
    </div>
  );
}
