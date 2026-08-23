import Link from "next/link";
import type { ReactNode } from "react";

type AuthShellProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export default function AuthShell({
  title,
  description,
  children,
}: AuthShellProps) {
  return (
    <main className="flex min-h-screen bg-[#1A1614] text-stone-100">
      <section className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-12">
        <Link
          href="/"
          className="mb-10 w-max font-serif text-2xl font-bold text-[#F5F5F0]"
        >
          Pivotr
        </Link>
        <div className="rounded-lg border border-stone-800 bg-[#292524]/70 p-6 shadow-2xl shadow-black/20 sm:p-8">
          <h1 className="font-serif text-3xl font-bold text-[#F5F5F0]">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-400">
            {description}
          </p>
          <div className="mt-7">{children}</div>
        </div>
      </section>
    </main>
  );
}
