import Groq from "groq-sdk";
import { convertToReactFlow } from "@/lib/adapter";
import type { RoadmapAnalysis } from "@/lib/adapter";
import {
  validateApprovedRoleEvidence,
  type RoleEvidenceMapping,
} from "@/lib/matching";
import {
  findExactCoveredSkills,
  validateRoadmapResponse,
} from "@/lib/roadmap";
import { verifyAiAccess } from "@/lib/ai-access";

export const runtime = "nodejs";

type SelectedRolePayload = {
  job_id?: unknown;
  job_title?: unknown;
  industry_sector?: unknown;
  required_skills?: unknown;
  raw_description?: unknown;
  profile_key?: unknown;
  role_family?: unknown;
  specialization?: unknown;
  seniority?: unknown;
  supporting_skills?: unknown;
  source_count?: unknown;
  dataset_version?: unknown;
  matchPercentage?: unknown;
  evidenceMappings?: unknown;
};

type SanitizedSelectedRole = {
  job_id?: string;
  job_title: string;
  industry_sector?: string;
  required_skills: string[];
  raw_description?: string;
  profile_key?: string;
  role_family?: string;
  specialization?: string;
  seniority?: string;
  supporting_skills?: string[];
  source_count?: number;
  dataset_version?: string;
  matchPercentage?: number;
  evidenceMappings: RoleEvidenceMapping[];
};

type GenerateRequestBody = {
  userBio?: unknown;
  selectedRole?: unknown;
  extractedSkills?: unknown;
};

const GROQ_MODEL = "openai/gpt-oss-20b";

function jsonError(message: string, status: number, code?: string) {
  return Response.json({ error: message, code }, { status });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function uniqueStrings(values: string[]) {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const value of values) {
    const trimmed = value.trim();
    const key = trimmed.toLowerCase();

    if (!trimmed || seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(trimmed);
  }

  return unique;
}

function normalizeStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return uniqueStrings(
    value.filter((item): item is string => typeof item === "string"),
  );
}

function normalizeRequiredSkills(value: unknown) {
  if (Array.isArray(value)) {
    return normalizeStringArray(value);
  }

  if (typeof value === "string") {
    return uniqueStrings(value.split(","));
  }

  return [];
}

function parseSelectedRole(value: unknown): SanitizedSelectedRole | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const role = value as SelectedRolePayload;

  if (!isNonEmptyString(role.job_title)) {
    return null;
  }

  const requiredSkills = normalizeRequiredSkills(role.required_skills);
  const requirementsByKey = new Map(
    requiredSkills.map((skill) => [skill.toLowerCase(), skill]),
  );
  const evidenceMappings = Array.isArray(role.evidenceMappings)
    ? role.evidenceMappings.flatMap((candidate) => {
        if (!isRecord(candidate)) return [];

        const userSkill = isNonEmptyString(candidate.userSkill)
          ? candidate.userSkill.trim()
          : null;
        const sourceEvidence = isNonEmptyString(candidate.sourceEvidence)
          ? candidate.sourceEvidence.trim()
          : null;
        const suppliedRequirement = isNonEmptyString(candidate.requiredSkill)
          ? candidate.requiredSkill.trim()
          : null;
        const requiredSkill = suppliedRequirement
          ? requirementsByKey.get(suppliedRequirement.toLowerCase())
          : undefined;
        const reasoning = isNonEmptyString(candidate.reasoning)
          ? candidate.reasoning.trim()
          : null;

        return userSkill && sourceEvidence && requiredSkill && reasoning
          ? [{ userSkill, sourceEvidence, requiredSkill, reasoning }]
          : [];
      })
    : [];

  return {
    job_id: isNonEmptyString(role.job_id) ? role.job_id.trim() : undefined,
    job_title: role.job_title.trim(),
    industry_sector: isNonEmptyString(role.industry_sector)
      ? role.industry_sector.trim()
      : undefined,
    required_skills: requiredSkills,
    raw_description: isNonEmptyString(role.raw_description)
      ? role.raw_description.trim()
      : undefined,
    profile_key: isNonEmptyString(role.profile_key) ? role.profile_key.trim() : undefined,
    role_family: isNonEmptyString(role.role_family) ? role.role_family.trim() : undefined,
    specialization: isNonEmptyString(role.specialization)
      ? role.specialization.trim()
      : undefined,
    seniority: isNonEmptyString(role.seniority) ? role.seniority.trim() : undefined,
    supporting_skills: normalizeStringArray(role.supporting_skills),
    source_count:
      typeof role.source_count === "number" && role.source_count > 0
        ? Math.round(role.source_count)
        : undefined,
    dataset_version: isNonEmptyString(role.dataset_version)
      ? role.dataset_version.trim()
      : undefined,
    matchPercentage:
      typeof role.matchPercentage === "number" ? role.matchPercentage : undefined,
    evidenceMappings,
  };
}

function buildPrompt(
  extractedSkills: string[],
  selectedRole: SanitizedSelectedRole,
  approvedFoundations: RoleEvidenceMapping[],
) {
  return JSON.stringify({
    task:
      "Every supplied required skill has already been determined missing. Create one concrete milestone for each of them. Software assigns the approved transferable foundations.",
    inputs: {
      extractedSkills,
      targetRole: selectedRole.job_title,
      requiredSkillsToClassify: selectedRole.required_skills,
      approvedFoundations: approvedFoundations.map((mapping) => ({
        userSkill: mapping.userSkill,
        requiredSkill: mapping.requiredSkill,
        reasoning: mapping.reasoning,
      })),
    },
    outputSchema: {
      coveredSkills: [],
      gapPaths: [
        {
          gapSkill: "exact requiredSkills value",
          milestoneTitle: "specific action and deliverable",
          milestoneDescription: "one concise, practical completion criterion",
        },
      ],
    },
  });
}

function buildMessages(
  extractedSkills: string[],
  selectedRole: SanitizedSelectedRole,
  approvedFoundations: RoleEvidenceMapping[],
) {
  return [
    {
      role: "system" as const,
      content: `Return one compact JSON object only.

Rules:
- Exact covered skills were removed before this request. Return coveredSkills as an empty array.
- Put every supplied required skill into gapPaths exactly once.
- Copy skill labels exactly from the supplied arrays. Never invent, rename, or omit skills.
- Do not classify or invent transferable relationships. Software will apply only approvedFoundations after your response.
- Include milestoneTitle and milestoneDescription in every gapPaths item.
- Milestone titles must name a concrete project, exercise, or deliverable. Never return only "Build <skill>", "Learn <skill>", "Study <skill>", or "Practice <skill>".
- Do not mention employers, UI layout, React Flow, coordinates, or styling.`,
    },
    {
      role: "user" as const,
      content: buildPrompt(extractedSkills, selectedRole, approvedFoundations),
    },
  ];
}

function canonicalKey(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

function normalizeGeneratedRoadmap(
  value: unknown,
  approvedByRequirement: Map<string, RoleEvidenceMapping>,
) {
  if (!isRecord(value) || !Array.isArray(value.gapPaths)) {
    return value;
  }

  return {
    ...value,
    gapPaths: value.gapPaths.map((candidate) => {
      if (!isRecord(candidate)) {
        return candidate;
      }

      const gapSkill = isNonEmptyString(candidate.gapSkill)
        ? candidate.gapSkill.trim()
        : "";
      const approvedMapping = approvedByRequirement.get(
        canonicalKey(gapSkill),
      );
      const milestone = isRecord(candidate.milestone)
        ? candidate.milestone
        : {
            title: candidate.milestoneTitle,
            description: candidate.milestoneDescription,
          };

      return {
        ...candidate,
        transferableSkill: approvedMapping?.userSkill ?? null,
        reasoning: approvedMapping?.reasoning ?? null,
        milestone,
      };
    }),
  };
}

export async function POST(request: Request) {
  let body: GenerateRequestBody;

  try {
    body = (await request.json()) as GenerateRequestBody;
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  if (!isNonEmptyString(body.userBio)) {
    return jsonError("Missing required userBio string.", 400);
  }

  const selectedRole = parseSelectedRole(body.selectedRole);

  if (!selectedRole) {
    return jsonError("Missing required selectedRole object.", 400);
  }

  if (selectedRole.required_skills.length === 0) {
    return jsonError(
      "The selected role has no required skills to analyze.",
      400,
    );
  }

  const extractedSkills = normalizeStringArray(body.extractedSkills);

  if (extractedSkills.length === 0) {
    return jsonError(
      "Missing extractedSkills from the experience analysis.",
      400,
    );
  }

  const accessError = await verifyAiAccess();
  if (accessError) return accessError;

  const exactCoveredSkills = findExactCoveredSkills(
    extractedSkills,
    selectedRole.required_skills,
  );
  const exactCoveredKeys = new Set(
    exactCoveredSkills.map((skill) => skill.requiredSkill.toLowerCase()),
  );
  const remainingRequiredSkills = selectedRole.required_skills.filter(
    (skill) => !exactCoveredKeys.has(skill.toLowerCase()),
  );
  const roleToClassify: SanitizedSelectedRole = {
    ...selectedRole,
    required_skills: remainingRequiredSkills,
  };
  let approvedByRequirement: Map<string, RoleEvidenceMapping>;

  try {
    approvedByRequirement = validateApprovedRoleEvidence(
      selectedRole.evidenceMappings,
      extractedSkills,
      remainingRequiredSkills,
      body.userBio.trim(),
    );
  } catch {
    return jsonError("Selected role contains invalid evidence mappings.", 400);
  }

  if (remainingRequiredSkills.length === 0) {
    const analysis: RoadmapAnalysis = {
      transferableSkills: extractedSkills,
      coveredSkills: exactCoveredSkills,
      gapPaths: [],
    };
    const graph = convertToReactFlow(analysis, selectedRole.job_title);

    return Response.json({
      nodes: graph.nodes,
      edges: graph.edges,
      analysis,
      selectedRole,
    });
  }

  const groqApiKey = process.env.GROQ_API_KEY;

  if (!groqApiKey) {
    return jsonError("Server is missing GROQ_API_KEY.", 500);
  }

  let content: string;

  try {
    const groq = new Groq({ apiKey: groqApiKey });
    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      response_format: { type: "json_object" },
      temperature: 0,
      max_completion_tokens: 2400,
      messages: buildMessages(
        extractedSkills,
        roleToClassify,
        [...approvedByRequirement.values()],
      ),
    });
    const generatedContent = completion.choices[0]?.message?.content;

    if (!isNonEmptyString(generatedContent)) {
      throw new Error("Groq returned an empty response.");
    }

    content = generatedContent;
  } catch (error) {
    console.error("[generate] Groq request failed:", error);

    return jsonError(
      "Roadmap generation service returned no usable result. Please retry.",
      502,
      "ROADMAP_GENERATION_FAILED",
    );
  }

  let validatedRoadmap: ReturnType<typeof validateRoadmapResponse>;

  try {
    const parsedResponse = normalizeGeneratedRoadmap(
      JSON.parse(content),
      approvedByRequirement,
    );
    validatedRoadmap = validateRoadmapResponse(
      parsedResponse,
      extractedSkills,
      remainingRequiredSkills,
    );

    if (validatedRoadmap.coveredSkills.length > 0) {
      throw new Error(
        "Only deterministic exact matches may be classified as covered.",
      );
    }
  } catch (error) {
    console.error("[generate] Invalid grounded roadmap response:", error);

    return jsonError(
      "Roadmap generation returned invalid or ungrounded data. Please retry.",
      502,
      "ROADMAP_VALIDATION_FAILED",
    );
  }

  const analysis: RoadmapAnalysis = {
    transferableSkills: extractedSkills,
    coveredSkills: [...exactCoveredSkills, ...validatedRoadmap.coveredSkills],
    gapPaths: validatedRoadmap.gapPaths,
  };
  const graph = convertToReactFlow(analysis, selectedRole.job_title);

  return Response.json({
    nodes: graph.nodes,
    edges: graph.edges,
    analysis,
    selectedRole,
  });
}
