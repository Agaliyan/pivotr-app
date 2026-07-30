import Groq from "groq-sdk";
import { createClient } from "@supabase/supabase-js";
import { pipeline } from "@xenova/transformers";
import {
  findExactCoveredSkills,
  preserveProficiencyQualifiers,
} from "@/lib/roadmap";

export const runtime = "nodejs";

type MatchRequestBody = {
  userBio?: unknown;
};

type SupabaseMatchedJob = {
  job_id?: string;
  job_title?: string;
  employer?: string;
  industry_sector?: string;
  required_skills?: string[] | string;
  raw_description?: string;
  similarity?: number;
  score?: number;
};

type SanitizedMatchedRole = {
  job_id?: string;
  job_title: string;
  industry_sector?: string;
  required_skills: string[];
  raw_description?: string;
  matchPercentage: number;
  coveredRequirementCount: number;
  totalRequirementCount: number;
};

type ExtractedSkillsResponse = {
  extractedSkills: string[];
};

type EmbeddingOutput = {
  data: Iterable<number>;
};

type FeatureExtractionPipeline = (
  text: string,
  options: {
    pooling: "mean";
    normalize: boolean;
  },
) => Promise<EmbeddingOutput>;

const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const GROQ_MODEL = "openai/gpt-oss-20b";
const EXPECTED_VECTOR_DIMENSIONS = 384;

let extractorPromise: ReturnType<typeof pipeline> | undefined;

function getExtractor() {
  extractorPromise ??= pipeline("feature-extraction", EMBEDDING_MODEL);
  return extractorPromise;
}

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

async function embedText(text: string) {
  const extractor = (await getExtractor()) as unknown as FeatureExtractionPipeline;
  const output = await extractor(text, {
    pooling: "mean",
    normalize: true,
  });
  const vector = Array.from(output.data, Number);

  if (vector.length !== EXPECTED_VECTOR_DIMENSIONS) {
    throw new Error(
      `Embedding dimension mismatch. Expected ${EXPECTED_VECTOR_DIMENSIONS}, received ${vector.length}.`,
    );
  }

  return vector;
}

function assertExtractedSkillsResponse(
  value: unknown,
): asserts value is ExtractedSkillsResponse {
  if (!value || typeof value !== "object") {
    throw new Error("Groq skill extraction must return a JSON object.");
  }

  const response = value as Partial<ExtractedSkillsResponse>;

  if (
    !Array.isArray(response.extractedSkills) ||
    !response.extractedSkills.every((skill) => typeof skill === "string")
  ) {
    throw new Error("Groq skill extraction did not match the required schema.");
  }
}

function normalizeRequiredSkills(requiredSkills: SupabaseMatchedJob["required_skills"]) {
  if (Array.isArray(requiredSkills)) {
    return requiredSkills;
  }

  if (typeof requiredSkills === "string") {
    return requiredSkills
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);
  }

  return [];
}

function toMatchPercentage(job: SupabaseMatchedJob, fallbackIndex: number) {
  const rawScore = typeof job.similarity === "number" ? job.similarity : job.score;

  if (typeof rawScore === "number" && Number.isFinite(rawScore)) {
    const percentage = rawScore <= 1 ? rawScore * 100 : rawScore;
    return Math.max(0, Math.min(100, Math.round(percentage)));
  }

  return Math.max(58, 76 - fallbackIndex * 7);
}

function sanitizeMatchedRole(
  job: SupabaseMatchedJob,
  index: number,
  extractedSkills: string[],
): SanitizedMatchedRole {
  const requiredSkills = normalizeRequiredSkills(job.required_skills);

  return {
    job_id: job.job_id,
    job_title: job.job_title ?? "Matched Tech Role",
    industry_sector: job.industry_sector,
    required_skills: requiredSkills,
    raw_description: job.raw_description,
    matchPercentage: toMatchPercentage(job, index),
    coveredRequirementCount: findExactCoveredSkills(
      extractedSkills,
      requiredSkills,
    ).length,
    totalRequirementCount: requiredSkills.length,
  };
}

function buildSkillExtractionPrompt(userBio: string) {
  return `
Extract the user's transferable professional skills from this career background.

Career background:
${userBio}

Return only valid JSON using this exact schema:
{
  "extractedSkills": ["string"]
}

Rules:
- Return 5 to 8 concise skills.
- Prefer skills that can transfer into software, data, cloud, product, QA, or project roles.
- Preserve explicit proficiency qualifiers from the background. For example, return "Basic SQL" rather than upgrading it to "SQL", and "Basic HTML/CSS" rather than "HTML/CSS".
- Never imply a higher proficiency than the user stated.
- Do not include markdown or prose outside JSON.
`.trim();
}

export async function POST(request: Request) {
  let body: MatchRequestBody;

  try {
    body = (await request.json()) as MatchRequestBody;
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  if (!isNonEmptyString(body.userBio)) {
    return jsonError("Missing required userBio string.", 400);
  }

  const userBio = body.userBio.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const groqApiKey = process.env.GROQ_API_KEY;

  if (!supabaseUrl || !supabaseKey || !groqApiKey) {
    return jsonError("Server is missing required API credentials.", 500);
  }

  try {
    const groq = new Groq({
      apiKey: groqApiKey,
    });
    const skillCompletion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      response_format: { type: "json_object" },
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content:
            "You extract transferable career skills as strict JSON. You do not recommend companies or expose employers.",
        },
        {
          role: "user",
          content: buildSkillExtractionPrompt(userBio),
        },
      ],
    });
    const content = skillCompletion.choices[0]?.message?.content;

    if (!content) {
      return jsonError("Groq returned an empty skill extraction response.", 500);
    }

    const parsedSkills: unknown = JSON.parse(content);
    assertExtractedSkillsResponse(parsedSkills);
    const extractedSkills = preserveProficiencyQualifiers(
      userBio,
      parsedSkills.extractedSkills,
    );

    const queryEmbedding = await embedText(
      `${userBio}\nExtracted skills: ${extractedSkills.join(", ")}`,
    );
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    const { data, error } = await supabase.rpc("match_jobs", {
      query_embedding: queryEmbedding,
      match_threshold: 0.2,
      match_count: 3,
    });

    if (error) {
      return jsonError(`Supabase match_jobs failed: ${error.message}`, 500);
    }

    const matchedRoles = ((data ?? []) as SupabaseMatchedJob[]).map(
      (job, index) => sanitizeMatchedRole(job, index, extractedSkills),
    );

    return Response.json({
      extractedSkills,
      matchedRoles,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return jsonError(`Match pipeline failed: ${message}`, 500);
  }
}
