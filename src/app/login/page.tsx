import { redirect } from "next/navigation";
import AuthForm from "@/components/auth/AuthForm";
import AuthShell from "@/components/auth/AuthShell";
import { getAuthenticatedUser, safeNextPath } from "@/lib/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const user = await getAuthenticatedUser();

  if (user) redirect("/dashboard");

  const params = await searchParams;
  const next = safeNextPath(params.next ?? null);

  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to continue your saved career analyses and roadmaps."
    >
      <AuthForm
        mode="login"
        next={next}
        initialMessage={
          params.error === "confirmation"
            ? "The confirmation link was invalid or expired. Request a new email or sign in if the account is already confirmed."
            : undefined
        }
      />
    </AuthShell>
  );
}
