import {
  LEARNING_CATALOG_VERSION,
  rankLearningResources,
  sanitizeGapSkills,
  type LearningResourceRow,
} from "@/lib/learning";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type LearningResourceRequest = {
  gapSkills?: unknown;
};

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}
export async function POST(request: Request) {
  let body: LearningResourceRequest;

  try {
    body = (await request.json()) as LearningResourceRequest;
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  const gapSkills = sanitizeGapSkills(body.gapSkills);

  if (gapSkills.length === 0) {
    return jsonError("Provide at least one recognized roadmap gap skill.", 400);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return jsonError("Sign in to load learning resources.", 401);

  const { data, error } = await supabase
    .from("learning_resources")
    .select(
      "id, skill_key, title, provider, url, resource_type, level, is_active",
    )
    .eq("is_active", true)
    .in("skill_key", gapSkills);

  if (error) {
    return jsonError(`Unable to load learning resources: ${error.message}`, 500);
  }

  return Response.json({
    guides: rankLearningResources(
      gapSkills,
      (data ?? []) as LearningResourceRow[],
    ),
    catalogVersion: LEARNING_CATALOG_VERSION,
  });
}
