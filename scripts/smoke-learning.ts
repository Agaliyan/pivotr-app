import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import {
  LEARNING_CATALOG_VERSION,
  rankLearningResources,
  type LearningResourceRow,
} from "../src/lib/learning";

config({ path: ".env.local" });

const fixtureSkills = [
  "React",
  "SQL",
  "UI/UX Design",
  "Workflow Automation",
  "AI-assisted Workflows",
  "NiFi",
  "Riverpod",
];
async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase server credentials in .env.local.");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error, count } = await supabase
    .from("learning_resources")
    .select(
      "id, skill_key, title, provider, url, resource_type, level, is_active",
      { count: "exact" },
    )
    .eq("is_active", true);

  if (error) throw error;

  const guides = rankLearningResources(
    fixtureSkills,
    (data ?? []) as LearningResourceRow[],
  );

  assert.equal(count, 147);
  assert.equal(guides.length, fixtureSkills.length);
  assert.ok(guides.every((guide) => guide.resources.length > 0));
  assert.ok(guides.every((guide) => guide.resources.length <= 3));
  assert.ok(
    guides
      .find((guide) => guide.gapSkill === "Workflow Automation")
      ?.resources.some((resource) => resource.provider === "n8n Academy"),
  );
  assert.ok(
    guides
      .find((guide) => guide.gapSkill === "AI-assisted Workflows")
      ?.resources.some((resource) => resource.provider === "UiPath Academy"),
  );

  console.log(
    JSON.stringify(
      {
        catalogVersion: LEARNING_CATALOG_VERSION,
        activeMappings: count,
        fixtures: guides.map((guide) => ({
          gapSkill: guide.gapSkill,
          resources: guide.resources.map((resource) => ({
            title: resource.title,
            provider: resource.provider,
            type: resource.resourceType,
          })),
        })),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
