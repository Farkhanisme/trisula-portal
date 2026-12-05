"use client";

import { useActionState } from "react";
import {
  resetUserPasswordAction,
  type ResetPasswordState,
} from "@/actions/platform";
import { Alert, buttonClasses } from "@/components/ui";

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<ResetPasswordState, FormData>(
    resetUserPasswordAction,
    null,
  );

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
          <code className="font-mono text-sm">
            {state.temporaryPassword}
          </code>
          . Tampil sekali; pengguna wajib menggantinya saat login.
        </Alert>
      ) : null}

      {state?.error ? <p className="text-xs text-danger-foreground">{state.error}</p> : null}
    </div>
  );
}
