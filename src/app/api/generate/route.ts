import Groq from "groq-sdk";
import { convertToReactFlow } from "@/lib/adapter";
import type { RoadmapAnalysis } from "@/lib/adapter";
import {
  findExactCoveredSkills,
  validateRoadmapResponse,
} from "@/lib/roadmap";

export const runtime = "nodejs";

type SelectedRolePayload = {
  job_id?: unknown;
  job_title?: unknown;
  industry_sector?: unknown;
  required_skills?: unknown;
  raw_description?: unknown;
  matchPercentage?: unknown;
};

type SanitizedSelectedRole = {
  job_id?: string;
  job_title: string;
  industry_sector?: string;
  required_skills: string[];
  raw_description?: string;
  matchPercentage?: number;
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

  return {
    job_id: isNonEmptyString(role.job_id) ? role.job_id.trim() : undefined,
    job_title: role.job_title.trim(),
    industry_sector: isNonEmptyString(role.industry_sector)
      ? role.industry_sector.trim()
      : undefined,
    required_skills: normalizeRequiredSkills(role.required_skills),
    raw_description: isNonEmptyString(role.raw_description)
      ? role.raw_description.trim()
      : undefined,
    matchPercentage:
      typeof role.matchPercentage === "number" ? role.matchPercentage : undefined,
  };
}

function buildPrompt(
  extractedSkills: string[],
  selectedRole: SanitizedSelectedRole,
) {
  return JSON.stringify({
    task:
      "Every supplied required skill has already been determined missing. Create one concrete learning path for each of them.",
    inputs: {
      extractedSkills,
      targetRole: selectedRole.job_title,
      requiredSkillsToClassify: selectedRole.required_skills,
    },
    outputSchema: {
      coveredSkills: [],
      gapPaths: [
        {
          gapSkill: "exact requiredSkills value",
          transferableSkill: "exact extractedSkills value or null",
          reasoning:
            "one sentence explaining the direct relationship, or null",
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
) {
  return [
    {
      role: "system" as const,
      content: `Return one compact JSON object only.

Rules:
- Exact covered skills were removed before this request. Return coveredSkills as an empty array.
- Put every supplied required skill into gapPaths exactly once.
- Copy skill labels exactly from the supplied arrays. Never invent, rename, or omit skills.
- A Basic, Beginner, Novice, or Introductory skill does not fully cover the corresponding unqualified role requirement. Keep the role skill as a gap and use the qualified skill as its transferable foundation.
- Never make a self-mapping such as "Data Analysis" to missing "Data Analysis".
- Only set transferableSkill when there is a direct domain relationship.
- Treat a lower-level or adjacent technical skill as a useful foundation when it directly supports the first learning step, even though it does not cover the requirement.
- Do not return null when a supplied skill is an obvious technical prerequisite or workflow foundation.
- Choose the most specific directly related transferable skill for each gap.
- Do not repeatedly reuse one broad skill when another supplied skill is a more specific direct foundation.
- Client Communication may support Stakeholder Reporting.
- Basic SQL may support Advanced SQL or a SQL-dependent analytics tool.
- Figma may support Wireframing or Prototyping, while Visual Hierarchy may support Design Systems.
- Introductory Python may support CI/CD Pipelines when scripting automation is the direct bridge.
- Basic HTML/CSS may support a frontend framework, and Data Management may support ETL Pipelines or Data Warehousing.
- Never map unrelated soft skills to Power BI, Python, React, or other technical tools.
- Use null for transferableSkill and reasoning when no direct antecedent exists.
- Include milestoneTitle and milestoneDescription in every gapPaths item.
- Milestone titles must name a concrete project, exercise, or deliverable. Never return only "Build <skill>", "Learn <skill>", "Study <skill>", or "Practice <skill>".
- Do not mention employers, UI layout, React Flow, coordinates, or styling.`,
    },
    {
      role: "user" as const,
      content: buildPrompt(extractedSkills, selectedRole),
    },
  ];
}

function normalizeGeneratedRoadmap(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.gapPaths)) {
    return value;
  }

  return {
    ...value,
    gapPaths: value.gapPaths.map((candidate) => {
      if (!isRecord(candidate) || isRecord(candidate.milestone)) {
        return candidate;
      }

      return {
        ...candidate,
        milestone: {
          title: candidate.milestoneTitle,
          description: candidate.milestoneDescription,
        },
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
      messages: buildMessages(extractedSkills, roleToClassify),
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
    const parsedResponse = normalizeGeneratedRoadmap(JSON.parse(content));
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
