import assert from "node:assert/strict";
import test from "node:test";
import {
  roleIdentity,
  sanitizeMatchedRole,
  sanitizeMatchedRoles,
  sanitizeStringArray,
} from "./persistence";

test("saved role snapshots exclude employer fields and normalize counts", () => {
  const role = sanitizeMatchedRole({
    job_id: "role-1",
    job_title: "Data Engineer",
    employer: "Hidden Employer",
    required_skills: ["Python", "SQL"],
    fitTier: "strong",
    fitExplanation: "Two grounded requirements support this pathway.",
    coveredRequirementCount: 1,
    coveredRequirements: [
      { requiredSkill: "SQL", evidenceSkill: "SQL" },
    ],
    transferableRequirementCount: 1,
    evidenceMappings: [
      {
        userSkill: "Data Processing",
        sourceEvidence: "processed weekly datasets",
        requiredSkill: "Python",
        reasoning: "Data processing supports learning scripted workflows.",
      },
    ],
    totalRequirementCount: 99,
  });

  assert.deepEqual(role, {
    job_id: "role-1",
    job_title: "Data Engineer",
    required_skills: ["Python", "SQL"],
    fitTier: "strong",
    fitExplanation: "Two grounded requirements support this pathway.",
    coveredRequirementCount: 1,
    coveredRequirements: [
      { requiredSkill: "SQL", evidenceSkill: "SQL" },
    ],
    transferableRequirementCount: 1,
    transitionFoundationCount: 0,
    transitionFoundations: [],
    totalRequirementCount: 2,
    evidenceMappings: [
      {
        userSkill: "Data Processing",
        sourceEvidence: "processed weekly datasets",
        requiredSkill: "Python",
        reasoning: "Data processing supports learning scripted workflows.",
      },
    ],
  });
  assert.equal("employer" in (role ?? {}), false);
});

test("invalid and excess matched roles are rejected or capped", () => {
  const roles = sanitizeMatchedRoles([
    { job_title: "Invalid", required_skills: [] },
    ...Array.from({ length: 5 }, (_, index) => ({
      job_title: `Role ${index}`,
      required_skills: ["Skill"],
      fitTier: "exploratory",
      fitExplanation: "One grounded requirement.",
    })),
  ]);

  assert.equal(roles.length, 3);
  assert.deepEqual(
    roles.map((role) => role.job_title),
    ["Role 0", "Role 1", "Role 2"],
  );
});

test("skill arrays are trimmed, deduplicated, and bounded", () => {
  assert.deepEqual(
    sanitizeStringArray([" SQL ", "sql", "Python", 3, ""], 2),
    ["SQL", "Python"],
  );
});

test("role identity prefers the database job id", () => {
  const role = sanitizeMatchedRole({
    job_id: "job-123",
    job_title: "Data Engineer",
    required_skills: ["SQL"],
    matchPercentage: 70,
  });

  assert.ok(role);
  assert.equal(roleIdentity(role), "job-123");
});
