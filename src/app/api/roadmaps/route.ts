import { createHash } from "node:crypto";
import { convertToReactFlow, type RoadmapAnalysis } from "@/lib/adapter";
import {
  isRoadmapAnalysis,
  ROADMAP_PROMPT_VERSION,
  roleIdentity,
  sanitizeMatchedRole,
  sanitizeMatchedRoles,
  sanitizeStringArray,
  type CareerAnalysisRow,
} from "@/lib/persistence";
import { validateRoadmapResponse } from "@/lib/roadmap";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type RoadmapRequest = {
  analysisId?: unknown;
  selectedRole?: unknown;
  analysis?: unknown;
};

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  let body: RoadmapRequest;

  try {
    body = (await request.json()) as RoadmapRequest;
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  const analysisId =
    typeof body.analysisId === "string" ? body.analysisId.trim() : "";
  const requestedRole = sanitizeMatchedRole(body.selectedRole);

  if (!analysisId || !requestedRole || !isRoadmapAnalysis(body.analysis)) {
    return jsonError("The roadmap result is incomplete and cannot be saved.", 400);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return jsonError("Sign in to save a roadmap.", 401);

  const { data: rawAnalysis, error: analysisError } = await supabase
    .from("career_analyses")
    .select("id, user_id, user_bio, extracted_skills, matched_roles, created_at")
    .eq("id", analysisId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (analysisError) {
    return jsonError(`Unable to load saved analysis: ${analysisError.message}`, 500);
  }

  if (!rawAnalysis) return jsonError("Saved analysis was not found.", 404);

  const savedAnalysis = rawAnalysis as CareerAnalysisRow;
  const extractedSkills = sanitizeStringArray(savedAnalysis.extracted_skills);
  const matchedRoles = sanitizeMatchedRoles(savedAnalysis.matched_roles);
  const selectedRole = matchedRoles.find(
    (role) => roleIdentity(role) === roleIdentity(requestedRole),
  );

  if (!selectedRole) {
    return jsonError("The selected role was not part of this analysis.", 400);
  }

  let analysis: RoadmapAnalysis;

  try {
    const validated = validateRoadmapResponse(
      body.analysis,
      extractedSkills,
      selectedRole.required_skills,
    );
    analysis = {
      transferableSkills: extractedSkills,
      coveredSkills: validated.coveredSkills,
      gapPaths: validated.gapPaths,
    };
  } catch {
    return jsonError("The roadmap failed grounded-data validation.", 400);
  }

  const graph = convertToReactFlow(analysis, selectedRole.job_title);
  const requestHash = createHash("sha256")
    .update(
      `${ROADMAP_PROMPT_VERSION}\n${analysisId}\n${roleIdentity(selectedRole)}`,
    )
    .digest("hex");
  const { data: existing, error: existingError } = await supabase
    .from("career_maps")
    .select("id, selected_role, analysis_snapshot, nodes, edges")
    .eq("user_id", user.id)
    .eq("request_hash", requestHash)
    .maybeSingle();

  if (existingError) {
    return jsonError(`Unable to check saved roadmaps: ${existingError.message}`, 500);
  }

  if (existing) {
    return Response.json({
      careerMapId: existing.id,
      selectedRole: existing.selected_role,
      analysis: existing.analysis_snapshot,
      nodes: existing.nodes,
      edges: existing.edges,
    });
  }

  const { data: careerMap, error: mapError } = await supabase
    .from("career_maps")
    .insert({
      user_id: user.id,
      analysis_id: analysisId,
      selected_role: selectedRole,
      analysis_snapshot: analysis,
      nodes: graph.nodes,
      edges: graph.edges,
      prompt_version: ROADMAP_PROMPT_VERSION,
      request_hash: requestHash,
    })
    .select("id")
    .single();

  if (mapError) {
    return jsonError(`Unable to save roadmap: ${mapError.message}`, 500);
  }

  if (analysis.gapPaths.length > 0) {
    const { error: stepsError } = await supabase.from("roadmap_steps").insert(
      analysis.gapPaths.map((path, index) => ({
        user_id: user.id,
        career_map_id: careerMap.id,
        gap_skill: path.gapSkill,
        milestone_title: path.milestone.title,
        milestone_description: path.milestone.description,
        sort_order: index,
      })),
    );

    if (stepsError) {
      await supabase.from("career_maps").delete().eq("id", careerMap.id);
      return jsonError(`Unable to save roadmap steps: ${stepsError.message}`, 500);
    }
  }

  return Response.json({
    careerMapId: careerMap.id,
    selectedRole,
    analysis,
    nodes: graph.nodes,
    edges: graph.edges,
  });
}
