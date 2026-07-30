import assert from "node:assert/strict";
import { loadEnvConfig } from "@next/env";
import { POST } from "../src/app/api/generate/route";

loadEnvConfig(process.cwd());

type SmokeRequest = {
  userBio: string;
  extractedSkills: string[];
  selectedRole: {
    job_title: string;
    required_skills: string[];
    matchPercentage: number;
  };
};

type SmokePayload = {
  error?: string;
  analysis?: {
    coveredSkills: Array<{
      requiredSkill: string;
      evidenceSkill: string;
    }>;
    gapPaths: Array<{
      gapSkill: string;
      transferableSkill: string | null;
      milestone: { title: string };
    }>;
  };
  nodes?: unknown[];
  edges?: unknown[];
};

async function runCase(name: string, body: SmokeRequest) {
  const request = new Request("http://localhost/api/generate", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const response = await POST(request);
  const payload = (await response.json()) as SmokePayload;

  console.log(
    JSON.stringify(
      {
        name,
        status: response.status,
        error: payload.error ?? null,
        coveredSkills: payload.analysis?.coveredSkills ?? [],
        gapPaths:
          payload.analysis?.gapPaths.map((path) => ({
            gapSkill: path.gapSkill,
            transferableSkill: path.transferableSkill,
            milestone: path.milestone.title,
          })) ?? [],
        nodeCount: payload.nodes?.length ?? 0,
        edgeCount: payload.edges?.length ?? 0,
      },
      null,
      2,
    ),
  );

  assert.equal(response.status, 200, `${name}: ${payload.error ?? "failed"}`);
  assert.ok(payload.analysis);

  return payload.analysis;
}

async function main() {
  const dataEngineer = await runCase("Data Engineer proficiency", {
    userBio:
      "I maintain laboratory quality logs and patient records, follow SOPs, and have self-taught basic SQL query experience.",
    extractedSkills: [
      "Laboratory Automation",
      "Quality Control",
      "Data Management",
      "Basic SQL",
      "Process Improvement",
      "Attention to Detail",
      "Regulatory Compliance",
    ],
    selectedRole: {
      job_title: "Data Engineer",
      required_skills: [
        "Python",
        "SQL",
        "Apache Spark",
        "ETL Pipelines",
        "Data Warehousing",
      ],
      matchPercentage: 72,
    },
  });
  const sqlGap = dataEngineer.gapPaths.find(
    (path) => path.gapSkill === "SQL",
  );

  assert.equal(sqlGap?.transferableSkill, "Basic SQL");
  assert.equal(
    dataEngineer.coveredSkills.some(
      (skill) => skill.requiredSkill === "SQL",
    ),
    false,
  );

  const uiUxDesigner = await runCase("UI/UX exact coverage", {
    userBio:
      "I create UI banners in Figma and Photoshop, run user surveys, and adjust layouts with basic HTML and CSS.",
    extractedSkills: [
      "UI Design",
      "Figma",
      "Photoshop",
      "Basic HTML/CSS",
      "User Research",
      "Visual Hierarchy",
      "User Empathy",
    ],
    selectedRole: {
      job_title: "UI/UX Designer",
      required_skills: [
        "Figma",
        "Wireframing",
        "User Research",
        "Prototyping",
        "Design Systems",
      ],
      matchPercentage: 84,
    },
  });
  const coveredRequirements = new Set(
    uiUxDesigner.coveredSkills.map((skill) => skill.requiredSkill),
  );

  assert.ok(coveredRequirements.has("Figma"));
  assert.ok(coveredRequirements.has("User Research"));
  assert.equal(
    uiUxDesigner.gapPaths.some(
      (path) => path.gapSkill === "User Research",
    ),
    false,
  );
}

void main();
