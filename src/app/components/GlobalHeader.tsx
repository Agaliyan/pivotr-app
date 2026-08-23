"use client";

import Link from "next/link";
import { LayoutDashboard, LogOut, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { signOutAction } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/client";

export default function GlobalHeader() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    void (async () => {
      const result = await supabase.auth.getUser();
      setIsAuthenticated(Boolean(result.data.user));
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: AuthChangeEvent, session: Session | null) => {
        setIsAuthenticated(Boolean(session?.user));
      },
    );

    return () => subscription.unsubscribe();
  }, []);

  return (
    <header className="sticky top-0 z-50 flex w-full items-center justify-between border-b border-stone-800/80 bg-[#292524]/90 px-4 py-4 backdrop-blur-md sm:px-8">
      <Link
        href="/"
        className="select-none font-serif text-2xl font-bold text-[#F5F5F0]"
      >
        Pivotr
      </Link>

      <div className="flex items-center gap-2">
        {isAuthenticated ? (
          <>
            <Link
              href="/dashboard"
              title="Dashboard"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-stone-700 text-stone-300 hover:border-amber-700 hover:text-amber-100"
            >
              <LayoutDashboard className="size-4" aria-hidden="true" />
              <span className="sr-only">Dashboard</span>
            </Link>
            <Link
              href="/settings"
              title="Account settings"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-stone-700 text-stone-300 hover:border-amber-700 hover:text-amber-100"
            >
              <Settings className="size-4" aria-hidden="true" />
              <span className="sr-only">Account settings</span>
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                title="Sign out"
                className="inline-flex size-9 items-center justify-center rounded-lg border border-stone-700 text-stone-300 hover:border-amber-700 hover:text-amber-100"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span className="sr-only">Sign out</span>
              </button>
            </form>
          </>
        ) : (
          <>
            <Link
              href="/login"
              className="px-3 py-2 text-sm font-medium text-stone-300 hover:text-[#F5F5F0]"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-[#F5F5F0] hover:bg-amber-800"
            >
              Sign Up
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
