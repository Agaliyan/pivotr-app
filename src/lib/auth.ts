import { redirect } from "next/navigation";
import { CONSENT_VERSION } from "./privacy";
import { createClient } from "./supabase/server";

export type UserProfile = {
  id: string;
  display_name: string;
  consent_version: string | null;
  consent_accepted_at: string | null;
};

export async function getAuthenticatedUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
}

export async function requireUser(nextPath = "/login") {
  const user = await getAuthenticatedUser();

  if (!user) {
    redirect(nextPath);
  }

  return user;
}

export async function getUserProfile(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, consent_version, consent_accepted_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load user profile: ${error.message}`);
  }

  return data as UserProfile | null;
}

export async function requireConsent() {
  const user = await requireUser("/login?next=/dashboard");
  const profile = await getUserProfile(user.id);

  if (
    !profile?.consent_accepted_at ||
    profile.consent_version !== CONSENT_VERSION
  ) {
    redirect("/consent");
  }

  return { user, profile };
}

export function safeNextPath(value: FormDataEntryValue | string | null) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "/dashboard";
  }

  return value;
}
