import Link from "next/link";
import DeleteAccountForm from "@/components/auth/DeleteAccountForm";
import GlobalHeader from "@/app/components/GlobalHeader";
import { requireConsent } from "@/lib/auth";

export default async function SettingsPage() {
  const { user, profile } = await requireConsent();

  return (
    <div className="min-h-screen bg-[#1A1614] text-stone-100">
      <GlobalHeader />
      <main className="mx-auto w-full max-w-4xl px-6 py-10">
        <Link
          href="/dashboard"
          className="text-sm text-amber-500 hover:text-amber-400"
        >
          Back to dashboard
        </Link>
        <h1 className="mt-5 font-serif text-4xl font-bold">
          Account settings
        </h1>
        <section className="mt-8 border-b border-stone-800 pb-8">
          <h2 className="text-lg font-semibold">Profile</h2>
          <dl className="mt-4 grid gap-3 text-sm text-stone-400">
            <div>
              <dt className="text-xs uppercase text-stone-500">Name</dt>
              <dd className="mt-1 text-stone-200">
                {profile.display_name || "Pivotr user"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-stone-500">Email</dt>
              <dd className="mt-1 text-stone-200">{user.email}</dd>
            </div>
          </dl>
        </section>
        <section className="py-8">
          <h2 className="text-lg font-semibold text-red-200">
            Delete account
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-400">
            Permanently deletes your profile, analyses, roadmaps, and milestone
            progress. This action cannot be reversed.
          </p>
          <DeleteAccountForm />
        </section>
      </main>
    </div>
  );
}
