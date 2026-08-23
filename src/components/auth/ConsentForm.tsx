"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { acceptConsentAction } from "@/app/auth/actions";
import { INITIAL_AUTH_STATE } from "@/lib/auth-form-state";

export default function ConsentForm() {
  const [state, action, pending] = useActionState(
    acceptConsentAction,
    INITIAL_AUTH_STATE,
  );

  return (
    <form action={action} className="flex flex-col gap-5">
      {state.message ? (
        <p role="alert" className="text-sm text-red-300">
          {state.message}
        </p>
      ) : null}

      <label className="flex items-start gap-3 rounded-lg border border-stone-700 bg-[#1A1614] p-4 text-sm leading-6 text-stone-300">
        <input
          type="checkbox"
          name="consent"
          value="accepted"
          className="mt-1 size-4 accent-amber-700"
        />
        <span>
          I consent to Pivotr processing the career text I submit using
          Supabase and the configured AI provider to extract skills, retrieve
          roles, and generate a roadmap. I understand that I can delete my
          saved data and account.
        </span>
      </label>

      {state.fieldErrors?.consent ? (
        <p className="text-xs text-red-300">{state.fieldErrors.consent}</p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 text-sm font-semibold text-[#F5F5F0] hover:bg-amber-800 disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : null}
        {pending ? "Saving consent" : "Accept and Continue"}
      </button>
    </form>
  );
}
