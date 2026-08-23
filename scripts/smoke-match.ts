import assert from "node:assert/strict";
import { loadEnvConfig } from "@next/env";
import { POST } from "../src/app/api/match/route";

loadEnvConfig(process.cwd());
process.env.PIVOTR_SMOKE_BYPASS_AUTH = "true";

type MatchPayload = {
  error?: string;
  extractedSkills?: string[];
  skillEvidence?: Array<{ skill: string; evidence: string }>;
  contextualCompetencies?: Array<{
    competencyId: string;
    competency: string;
    evidence: string;
  }>;
  matchedRoles?: Array<{
    job_title: string;
    fitTier: "strong" | "exploratory";
    coveredRequirementCount: number;
    transferableRequirementCount: number;
    transitionFoundationCount: number;
    evidenceMappings: Array<{
      userSkill: string;
      requiredSkill: string;
    }>;
    matchPercentage?: number;
  }>;
  matchStatus?: "grounded_matches" | "no_reliable_match";
};

async function runCase(name: string, userBio: string) {
  const response = await POST(
    new Request("http://localhost/api/match", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userBio }),
    }),
  );
  const payload = (await response.json()) as MatchPayload;

  console.log(
    JSON.stringify(
      {
        name,
        status: response.status,
        error: payload.error ?? null,
        extractedSkills: payload.extractedSkills ?? [],
        matchStatus: payload.matchStatus,
        matchedRoles:
          payload.matchedRoles?.map((role) => ({
            title: role.job_title,
            tier: role.fitTier,
            exact: role.coveredRequirementCount,
            transferable: role.transferableRequirementCount,
            foundations: role.transitionFoundationCount,
            mappings: role.evidenceMappings,
          })) ?? [],
      },
      null,
      2,
    ),
  );

  assert.equal(response.status, 200, payload.error ?? `${name} failed`);
  assert.ok(payload.extractedSkills?.length);
  assert.equal(payload.skillEvidence?.length, payload.extractedSkills?.length);

  for (const role of payload.matchedRoles ?? []) {
    assert.equal("matchPercentage" in role, false);
    assert.ok(
      role.coveredRequirementCount +
        role.transferableRequirementCount +
        role.transitionFoundationCount >
        0,
      `${role.job_title} was returned without grounded evidence.`,
    );
  }

  return payload;
}

async function main() {
  const designer = await runCase(
    "Graphic designer",
    "2 years of experience as a Graphic and Visual Designer. I create UI banners in Figma and Photoshop, run user survey polls, adjust landing page layouts using basic HTML and CSS, and apply visual hierarchy and typography.",
  );

  assert.ok(
    designer.matchedRoles?.some((role) => role.job_title === "UI/UX Designer"),
    "The grounded UI/UX fixture did not retrieve UI/UX Designer.",
  );

  const laboratoryTechnologist = await runCase(
    "Laboratory technologist",
    "2 years as a Medical Laboratory Technologist. I operate pathology analyzers, maintain quality control logs, manage patient specimen records in a lab database, follow ISO procedures, and write basic SQL queries.",
  );

  assert.ok(
    laboratoryTechnologist.matchedRoles?.every(
      (role) =>
        role.coveredRequirementCount + role.transferableRequirementCount > 0,
    ),
    "Every laboratory pathway must contain grounded evidence.",
  );

  const chef = await runCase(
    "Chef career translation",
    "I have worked as a chef for four years, preparing meals, managing kitchen inventory, coordinating busy service periods, and following food safety checks.",
  );

  assert.ok(
    chef.contextualCompetencies?.length,
    "The chef fixture should produce grounded cross-industry competencies.",
  );
  assert.ok(
    chef.matchedRoles?.length,
    "The chef fixture should produce at least one responsible pivot pathway.",
  );
  assert.ok(
    chef.matchedRoles?.every(
      (role) =>
        role.coveredRequirementCount === 0 &&
        role.transitionFoundationCount > 0,
    ),
    "Chef pathways must separate pivot foundations from current technical coverage.",
  );
}

void main();
