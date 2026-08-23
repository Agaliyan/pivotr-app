"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useActionState } from "react";
import { deleteAccountAction } from "@/app/auth/actions";
import { INITIAL_AUTH_STATE } from "@/lib/auth-form-state";

export default function DeleteAccountForm() {
  const [state, action, pending] = useActionState(
    deleteAccountAction,
    INITIAL_AUTH_STATE,
  );

  return (
    <form action={action} className="mt-5 max-w-md space-y-4">
      <label className="flex flex-col gap-2 text-sm text-stone-300">
        Type <strong className="text-stone-100">DELETE</strong> to confirm
        <input
          name="confirmation"
          className="h-11 rounded-lg border border-red-900/60 bg-[#1A1614] px-3 outline-none focus:border-red-700"
          autoComplete="off"
        />
      </label>
      {state.message ? (
        <p role="alert" className="text-sm text-red-300">
          {state.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-800 px-4 text-sm font-semibold text-red-200 hover:bg-red-950/40 disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 className="size-4" aria-hidden="true" />
        )}
        Delete account and data
      </button>
    </form>
  );
}
