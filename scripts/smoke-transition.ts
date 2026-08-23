import assert from "node:assert/strict";
import { loadEnvConfig } from "@next/env";
import { POST } from "../src/app/api/match/route";

loadEnvConfig(process.cwd());
process.env.PIVOTR_SMOKE_BYPASS_AUTH = "true";

type TransitionPayload = {
  error?: string;
  extractedSkills?: string[];
  contextualCompetencies?: Array<{
    competencyId: string;
    competency: string;
    evidence: string;
  }>;
  matchedRoles?: Array<{
    job_title: string;
    role_family?: string;
    specialization?: string;
    coveredRequirementCount: number;
    transitionFoundationCount: number;
    transitionFoundations: Array<{
      competency: string;
      sourceEvidence: string;
    }>;
  }>;
};

const cases = [
  {
    name: "Restaurant chef",
    expectedSpecializations: [
      "quality-assurance",
      "implementation-consulting",
      "workflow-automation",
    ],
    bio: "I have worked as a restaurant chef for four years. I coordinate kitchen staff during busy shifts, follow strict food safety procedures, monitor ingredient stock, reduce waste, maintain consistent quality, and train junior employees. I regularly solve unexpected operational problems and work under tight deadlines. I have no programming, software development, or IT experience, but I want to explore careers in technology.",
  },
  {
    name: "Retail supervisor",
    expectedSpecializations: [
      "technical-support",
      "business-analysis",
      "implementation-consulting",
      "workflow-automation",
    ],
    bio: "I have three years of experience supervising a retail store. My responsibilities include allocating staff shifts, handling customer complaints, monitoring inventory, reviewing sales performance, training new employees, and reporting operational issues to management. I am organized, comfortable communicating with different stakeholders, and experienced in improving daily processes. I have never worked in a technical role.",
  },
  {
    name: "School teacher",
    expectedSpecializations: ["technical-support", "implementation-consulting"],
    bio: "I have worked as a secondary school teacher for five years. I prepare lesson plans, explain complex subjects clearly, assess student performance, maintain academic records, coordinate with parents, and adapt lessons based on individual learning needs. I also organize school activities and mentor students. I have no professional technology experience and want to understand which technology career paths could suit my existing strengths.",
  },
  {
    name: "Human resources coordinator",
    expectedSpecializations: [
      "ui-ux-design",
      "business-analysis",
      "implementation-consulting",
    ],
    bio: "I have four years of experience as a human resources coordinator. I conduct interviews, maintain employee records, coordinate onboarding, prepare policy documents, handle employee concerns, organize training sessions, and communicate with department managers. I am experienced in gathering information, documenting processes, and coordinating multiple stakeholders. I do not have a software engineering or IT background.",
  },
  {
    name: "Warehouse coordinator",
    expectedSpecializations: [
      "workflow-automation",
      "implementation-consulting",
      "technical-support",
      "data-engineering",
    ],
    bio: "I have worked in warehouse operations for three years. I coordinate incoming and outgoing goods, maintain inventory records, investigate stock discrepancies, enforce safety procedures, prepare operational reports, and communicate with suppliers and delivery teams. I am methodical and experienced in process improvement, but I have no programming or technical systems experience.",
  },
  {
    name: "Bank customer service officer",
    expectedSpecializations: [
      "technical-support",
      "quality-assurance",
      "business-analysis",
    ],
    bio: "I have three years of experience as a customer service officer at a bank. I verify customer information, resolve account-related complaints, explain financial procedures, maintain confidential records, escalate unusual cases, and follow strict regulatory policies. I am patient, detail-oriented, and comfortable investigating problems. I have no coding, networking, cloud, or software development experience.",
  },
  {
    name: "Manufacturing quality inspector",
    expectedSpecializations: ["quality-assurance", "technical-support"],
    bio: "I have four years of experience as a quality inspector in a manufacturing facility. I inspect products against documented standards, record defects, investigate recurring quality problems, conduct compliance checks, prepare audit reports, and work with production teams to improve processes. I strictly follow standard operating procedures and have no professional experience in software or information technology.",
  },
  {
    name: "Event coordinator",
    expectedSpecializations: [
      "business-analysis",
      "implementation-consulting",
      "workflow-automation",
    ],
    bio: "I have worked as an event coordinator for three years. I gather client requirements, manage schedules and budgets, coordinate vendors, handle last-minute problems, document event plans, and communicate progress to clients and internal teams. I am experienced in organizing complex projects but have no technical qualifications or software development experience.",
  },
] as const;

async function runCase(testCase: (typeof cases)[number]) {
  const response = await POST(
    new Request("http://localhost/api/match", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userBio: testCase.bio }),
    }),
  );
  const payload = (await response.json()) as TransitionPayload;

  console.log(
    JSON.stringify({
      name: testCase.name,
      status: response.status,
      error: payload.error ?? null,
      competencies:
        payload.contextualCompetencies?.map(({ competency }) => competency) ?? [],
      roles:
        payload.matchedRoles?.map((role) => ({
          title: role.job_title,
          specialization: role.specialization,
          currentCoverage: role.coveredRequirementCount,
          foundations: role.transitionFoundationCount,
        })) ?? [],
    }),
  );

  assert.equal(response.status, 200, payload.error ?? `${testCase.name} failed`);
  assert.ok(
    payload.contextualCompetencies?.length,
    `${testCase.name} produced no translated competencies.`,
  );
  assert.ok(payload.matchedRoles?.length, `${testCase.name} produced no pathways.`);
  assert.ok(
    payload.matchedRoles.every(
      (role) =>
        role.coveredRequirementCount === 0 &&
        role.transitionFoundationCount > 0 &&
        role.transitionFoundations.every(({ sourceEvidence }) =>
          testCase.bio.toLowerCase().includes(sourceEvidence.toLowerCase()),
        ),
    ),
    `${testCase.name} mixed pivot foundations with fabricated current coverage.`,
  );
  assert.ok(
    payload.matchedRoles.some((role) =>
      new Set<string>(testCase.expectedSpecializations).has(
        role.specialization ?? "",
      ),
    ),
    `${testCase.name} did not return an expected transition family.`,
  );
}

async function main() {
  for (const testCase of cases) {
    await runCase(testCase);
  }
}

void main();
