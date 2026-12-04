"use client";

import { useActionState } from "react";
import {
  resetUserPasswordAction,
  type ResetPasswordState,
} from "@/actions/platform";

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
          className="rounded-full border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Mereset…" : "Reset password"}
        </button>
      </form>

      {state?.temporaryPassword ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          Password sementara:{" "}
          <code className="font-mono text-sm">
            {state.temporaryPassword}
          </code>
          . Tampil sekali; pengguna wajib menggantinya saat login.
        </p>
      ) : null}

      {state?.error ? (
        <p className="text-xs text-red-300">{state.error}</p>
      ) : null}
    </div>
  );
}
