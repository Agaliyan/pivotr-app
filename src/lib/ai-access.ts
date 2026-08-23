import { CONSENT_VERSION } from "./privacy";
import { createClient } from "./supabase/server";

export async function verifyAiAccess() {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.PIVOTR_SMOKE_BYPASS_AUTH === "true"
  ) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json(
      { error: "Sign in before processing career information." },
      { status: 401 },
    );
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("consent_version, consent_accepted_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    return Response.json(
      { error: `Unable to verify privacy consent: ${error.message}` },
      { status: 500 },
    );
  }

  if (
    !profile?.consent_accepted_at ||
    profile.consent_version !== CONSENT_VERSION
  ) {
    return Response.json(
      { error: "Accept the privacy disclosure before processing career data." },
      { status: 403 },
    );
  }

  return null;
}
