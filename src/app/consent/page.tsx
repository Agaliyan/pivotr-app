import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import ConsentForm from "@/components/auth/ConsentForm";
import { getUserProfile, requireUser } from "@/lib/auth";
import { CONSENT_VERSION } from "@/lib/privacy";

export default async function ConsentPage() {
  const user = await requireUser("/login?next=/consent");
  const profile = await getUserProfile(user.id);

  if (
    profile?.consent_accepted_at &&
    profile.consent_version === CONSENT_VERSION
  ) {
    redirect("/dashboard");
  }

  return (
    <AuthShell
      title="Before your first analysis"
      description="Pivotr processes career information to extract skills and generate a role-specific roadmap. Review and accept this disclosure before continuing."
    >
      <ConsentForm />
    </AuthShell>
  );
}
