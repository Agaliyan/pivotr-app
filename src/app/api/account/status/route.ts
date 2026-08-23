import { CONSENT_VERSION } from "@/lib/privacy";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ authenticated: false, consentAccepted: false });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("consent_version, consent_accepted_at")
    .eq("id", user.id)
    .maybeSingle();

  return Response.json({
    authenticated: true,
    consentAccepted: Boolean(
      profile?.consent_accepted_at &&
        profile.consent_version === CONSENT_VERSION,
    ),
  });
}
