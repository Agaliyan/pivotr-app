import { createHash } from "node:crypto";
import { CONSENT_VERSION } from "@/lib/privacy";
import {
  ANALYSIS_PIPELINE_VERSION,
  sanitizeMatchedRoles,
  sanitizeStringArray,
} from "@/lib/persistence";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type AnalysisRequest = {
  userBio?: unknown;
  extractedSkills?: unknown;
  matchedRoles?: unknown;
};

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  let body: AnalysisRequest;

  try {
    body = (await request.json()) as AnalysisRequest;
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  const userBio = typeof body.userBio === "string" ? body.userBio.trim() : "";
  const extractedSkills = sanitizeStringArray(body.extractedSkills);
  const matchedRoles = sanitizeMatchedRoles(body.matchedRoles);

  if (!userBio || userBio.length > 20000) {
    return jsonError("Career background must contain 1 to 20,000 characters.", 400);
  }

  if (extractedSkills.length === 0 || !Array.isArray(body.matchedRoles)) {
    return jsonError("The analysis result is incomplete and cannot be saved.", 400);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return jsonError("Sign in to save an analysis.", 401);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("consent_version, consent_accepted_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return jsonError(`Unable to verify consent: ${profileError.message}`, 500);
  }

  if (
    !profile?.consent_accepted_at ||
    profile.consent_version !== CONSENT_VERSION
  ) {
    return jsonError("Accept the privacy disclosure before saving data.", 403);
  }

  const requestHash = createHash("sha256")
    .update(`${ANALYSIS_PIPELINE_VERSION}\n${userBio}`)
    .digest("hex");
  const { data, error } = await supabase
    .from("career_analyses")
    .upsert(
      {
        user_id: user.id,
        user_bio: userBio,
        extracted_skills: extractedSkills,
        matched_roles: matchedRoles,
        pipeline_version: ANALYSIS_PIPELINE_VERSION,
        request_hash: requestHash,
      },
      { onConflict: "user_id,request_hash" },
    )
    .select("id")
    .single();

  if (error) {
    return jsonError(`Unable to save analysis: ${error.message}`, 500);
  }

  return Response.json({ analysisId: data.id });
}
