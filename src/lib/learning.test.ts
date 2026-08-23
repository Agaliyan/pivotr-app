import assert from "node:assert/strict";
import test from "node:test";
import roleProfiles from "../../data/processed/role_profiles.json";
import {
  expandLearningCatalog,
  LEARNING_CATALOG_VERSION,
  rankLearningResources,
  sanitizeGapSkills,
} from "./learning";

test("learning catalogue covers every required skill in the active role profiles", () => {
  const requiredSkills = new Set(
    roleProfiles.flatMap((profile) => profile.required_skills),
  );
  const coveredSkills = new Set(
    expandLearningCatalog().map((resource) => resource.skill_key),
  );

  assert.ok(LEARNING_CATALOG_VERSION.startsWith("learning-v1"));
  assert.deepEqual(
    [...requiredSkills].filter((skill) => !coveredSkills.has(skill)),
    [],
  );
});

test("gap input accepts only exact catalogue skills and removes duplicates", () => {
  assert.deepEqual(
    sanitizeGapSkills([" React ", "react", "Power BI", "Docker"]),
    ["React", "Docker"],
  );
});

test("resource ranking returns verified exact-skill resources without cross-skill fallbacks", () => {
  const rows = expandLearningCatalog();
  const guides = rankLearningResources(["React", "NiFi"], rows);

  assert.equal(guides.length, 2);
  assert.equal(guides[0].gapSkill, "React");
  assert.ok(guides[0].resources.length >= 1);
  assert.ok(guides[0].resources.length <= 3);
  assert.ok(guides[0].resources.every((resource) => resource.url.startsWith("https://")));
  assert.equal(guides[1].gapSkill, "NiFi");
  assert.ok(guides[1].resources.some((resource) => resource.provider === "Apache NiFi"));
  assert.ok(
    guides[1].resources.every(
      (resource) => !resource.title.toLowerCase().includes("react"),
    ),
  );
});
