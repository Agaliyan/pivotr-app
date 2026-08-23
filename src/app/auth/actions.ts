"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { CONSENT_VERSION } from "@/lib/privacy";
import { requireUser, safeNextPath } from "@/lib/auth";
import type { AuthFormState } from "@/lib/auth-form-state";

function stringField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function passwordError(password: string) {
  if (password.length < 8) {
    return "Use at least 8 characters.";
  }

  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Include at least one letter and one number.";
  }

  return null;
}

function loginErrorMessage(error: {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
}) {
  if (
    error.status === 0 ||
    error.name === "AuthRetryableFetchError" ||
    error.message?.toLowerCase().includes("fetch failed")
  ) {
    return "Unable to reach the authentication service. Please try again shortly.";
  }

  if (error.code === "email_not_confirmed") {
    return "Confirm your email address before signing in.";
  }

  return "Email or password is incorrect.";
}

export async function loginAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = stringField(formData, "email").toLowerCase();
  const password = stringField(formData, "password");
  const next = safeNextPath(formData.get("next"));
  const fieldErrors: AuthFormState["fieldErrors"] = {};

  if (!validEmail(email)) fieldErrors.email = "Enter a valid email address.";
  if (!password) fieldErrors.password = "Enter your password.";

  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { status: "error", message: loginErrorMessage(error) };
  }

  revalidatePath("/", "layout");
  redirect(next);
}

export async function signupAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const displayName = stringField(formData, "displayName");
  const email = stringField(formData, "email").toLowerCase();
  const password = stringField(formData, "password");
  const fieldErrors: AuthFormState["fieldErrors"] = {};

  if (displayName.length < 2 || displayName.length > 120) {
    fieldErrors.displayName = "Enter a name between 2 and 120 characters.";
  }
  if (!validEmail(email)) fieldErrors.email = "Enter a valid email address.";

  const invalidPassword = passwordError(password);
  if (invalidPassword) fieldErrors.password = invalidPassword;

  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", fieldErrors };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${getSiteUrl()}/auth/callback?next=/consent`,
    },
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/consent");
  }

  return {
    status: "success",
    message: "Check your email and confirm your account to continue.",
  };
}

export async function forgotPasswordAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = stringField(formData, "email").toLowerCase();

  if (!validEmail(email)) {
    return {
      status: "error",
      fieldErrors: { email: "Enter a valid email address." },
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getSiteUrl()}/auth/callback?next=/reset-password`,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  return {
    status: "success",
    message:
      "If an account exists for that email, a password reset link has been sent.",
  };
}

export async function resetPasswordAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const password = stringField(formData, "password");
  const invalidPassword = passwordError(password);

  if (invalidPassword) {
    return {
      status: "error",
      fieldErrors: { password: invalidPassword },
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "The reset session has expired. Request a new password link.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function acceptConsentAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const user = await requireUser("/login?next=/consent");

  if (formData.get("consent") !== "accepted") {
    return {
      status: "error",
      fieldErrors: {
        consent: "Consent is required before Pivotr can process career data.",
      },
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    display_name:
      typeof user.user_metadata.display_name === "string"
        ? user.user_metadata.display_name.slice(0, 120)
        : "",
    consent_version: CONSENT_VERSION,
    consent_accepted_at: new Date().toISOString(),
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function deleteCareerMapAction(formData: FormData) {
  const user = await requireUser("/login?next=/dashboard");
  const mapId = stringField(formData, "mapId");

  if (mapId) {
    const supabase = await createClient();
    await supabase
      .from("career_maps")
      .delete()
      .eq("id", mapId)
      .eq("user_id", user.id);
  }

  revalidatePath("/dashboard");
}

export async function deleteAnalysisAction(formData: FormData) {
  const user = await requireUser("/login?next=/dashboard");
  const analysisId = stringField(formData, "analysisId");

  if (analysisId) {
    const supabase = await createClient();
    await supabase
      .from("career_analyses")
      .delete()
      .eq("id", analysisId)
      .eq("user_id", user.id);
  }

  revalidatePath("/dashboard");
}

export async function deleteAccountAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const user = await requireUser("/login");
  const confirmation = stringField(formData, "confirmation");

  if (confirmation !== "DELETE") {
    return {
      status: "error",
      message: "Type DELETE exactly to confirm account deletion.",
    };
  }

  try {
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.deleteUser(user.id);

    if (error) {
      return { status: "error", message: error.message };
    }
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Account deletion failed.",
    };
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
