import { redirect } from "next/navigation";
import AuthForm from "@/components/auth/AuthForm";
import AuthShell from "@/components/auth/AuthShell";
import { getAuthenticatedUser } from "@/lib/auth";

export default async function SignupPage() {
  const user = await getAuthenticatedUser();

  if (user) redirect("/dashboard");

  return (
    <AuthShell
      title="Create your account"
      description="Save your analyses, return to roadmaps, and track your pivot securely."
    >
      <AuthForm mode="signup" />
    </AuthShell>
  );
}
