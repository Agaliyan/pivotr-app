"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import {
  forgotPasswordAction,
  loginAction,
  resetPasswordAction,
  signupAction,
} from "@/app/auth/actions";
import { INITIAL_AUTH_STATE } from "@/lib/auth-form-state";

type AuthMode = "login" | "signup" | "forgot" | "reset";

type AuthFormProps = {
  mode: AuthMode;
  next?: string;
  initialMessage?: string;
};

const actions = {
  login: loginAction,
  signup: signupAction,
  forgot: forgotPasswordAction,
  reset: resetPasswordAction,
};

const submitLabels = {
  login: "Sign In",
  signup: "Create Account",
  forgot: "Send Reset Link",
  reset: "Update Password",
};

export default function AuthForm({
  mode,
  next = "/dashboard",
  initialMessage,
}: AuthFormProps) {
  const [state, action, pending] = useActionState(
    actions[mode],
    INITIAL_AUTH_STATE,
  );

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="next" value={next} />

      {initialMessage ? (
        <p className="rounded-lg border border-amber-700/40 bg-amber-700/10 px-4 py-3 text-sm text-amber-100">
          {initialMessage}
        </p>
      ) : null}

      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-red-900/60 bg-red-950/30 text-red-200"
              : "border-emerald-800/60 bg-emerald-950/20 text-emerald-200"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      {mode === "signup" ? (
        <label className="flex flex-col gap-2 text-sm font-medium text-stone-200">
          Name
          <input
            name="displayName"
            type="text"
            autoComplete="name"
            required
            className="h-11 rounded-lg border border-stone-700 bg-[#1A1614] px-3 text-stone-100 outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
          />
          {state.fieldErrors?.displayName ? (
            <span className="text-xs text-red-300">
              {state.fieldErrors.displayName}
            </span>
          ) : null}
        </label>
      ) : null}

      {mode !== "reset" ? (
        <label className="flex flex-col gap-2 text-sm font-medium text-stone-200">
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="h-11 rounded-lg border border-stone-700 bg-[#1A1614] px-3 text-stone-100 outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
          />
          {state.fieldErrors?.email ? (
            <span className="text-xs text-red-300">
              {state.fieldErrors.email}
            </span>
          ) : null}
        </label>
      ) : null}

      {mode === "login" || mode === "signup" || mode === "reset" ? (
        <label className="flex flex-col gap-2 text-sm font-medium text-stone-200">
          {mode === "reset" ? "New password" : "Password"}
          <input
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={8}
            className="h-11 rounded-lg border border-stone-700 bg-[#1A1614] px-3 text-stone-100 outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
          />
          {state.fieldErrors?.password ? (
            <span className="text-xs text-red-300">
              {state.fieldErrors.password}
            </span>
          ) : null}
        </label>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 text-sm font-semibold text-[#F5F5F0] transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : null}
        {pending ? "Please wait" : submitLabels[mode]}
      </button>

      {mode === "login" ? (
        <div className="flex items-center justify-between gap-4 text-sm">
          <Link href="/signup" className="text-amber-500 hover:text-amber-400">
            Create account
          </Link>
          <Link
            href="/forgot-password"
            className="text-stone-400 hover:text-stone-200"
          >
            Forgot password?
          </Link>
        </div>
      ) : null}

      {mode === "signup" || mode === "forgot" ? (
        <Link
          href="/login"
          className="text-center text-sm text-stone-400 hover:text-stone-200"
        >
          Back to sign in
        </Link>
      ) : null}
    </form>
  );
}
