import { mkdir, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import catalog from "../../data/learning/learning_resources.json";
import roleProfiles from "../../data/processed/role_profiles.json";
import { expandLearningCatalog } from "../../src/lib/learning";

config({ path: ".env.local" });

const argumentsSet = new Set(process.argv.slice(2));
const isDryRun = argumentsSet.has("--dry-run");
const shouldCheckLinks = argumentsSet.has("--check-links");
const LINK_CHECK_CONCURRENCY = 6;
const LINK_TIMEOUT_MS = 15_000;

function canonicalKey(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

function validateCatalog() {
  const requiredSkills = new Set(
    roleProfiles.flatMap((profile) => profile.required_skills),
  );
  const coveredSkills = new Set<string>();
  const resourceIds = new Set<string>();
  const skillUrls = new Set<string>();

  if (!catalog.catalogVersion.trim()) {
    throw new Error("Learning catalogue is missing catalogVersion.");
  }

  for (const [index, resource] of catalog.resources.entries()) {
    if (!resource.id.trim() || resourceIds.has(resource.id)) {
      throw new Error(`Resource ${index + 1} has a missing or duplicate id.`);
    }
    resourceIds.add(resource.id);

    if (!resource.title.trim() || !resource.provider.trim()) {
      throw new Error(`Resource ${resource.id} is missing title or provider.`);
    }

    const parsedUrl = new URL(resource.url);
    if (parsedUrl.protocol !== "https:") {
      throw new Error(`Resource ${resource.id} must use HTTPS.`);
    }

    if (resource.skillKeys.length === 0) {
      throw new Error(`Resource ${resource.id} must map to at least one skill.`);
    }

    for (const skill of resource.skillKeys) {
      if (!requiredSkills.has(skill)) {
        throw new Error(`${resource.id} maps to unknown role skill ${skill}.`);
      }

      const skillUrl = `${canonicalKey(skill)}\n${resource.url}`;
      if (skillUrls.has(skillUrl)) {
        throw new Error(`Duplicate skill and URL mapping: ${skill} -> ${resource.url}`);
      }
      skillUrls.add(skillUrl);
      coveredSkills.add(skill);
    }
  }

  const missingSkills = [...requiredSkills].filter(
    (skill) => !coveredSkills.has(skill),
  );

  if (missingSkills.length > 0) {
    throw new Error(`Catalogue has no resources for: ${missingSkills.join(", ")}`);
  }

  return {
    requiredSkillCount: requiredSkills.size,
    uniqueResourceCount: catalog.resources.length,
    expandedMappingCount: expandLearningCatalog().length,
  };
}

function probeUrl(url: string, redirectsRemaining = 5): Promise<number> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const request = (parsedUrl.protocol === "https:" ? httpsRequest : httpRequest)(
      parsedUrl,
      {
        method: "GET",
        headers: {
          "User-Agent": "PivotrLearningCatalog/1.0 (+academic resource verification)",
          Accept: "text/html,application/xhtml+xml",
          Connection: "close",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        response.destroy();

        if (
          status >= 300 &&
          status < 400 &&
          location &&
          redirectsRemaining > 0
        ) {
          resolve(
            probeUrl(
              new URL(location, parsedUrl).toString(),
              redirectsRemaining - 1,
            ),
          );
          return;
        }

        resolve(status);
      },
    );

    request.setTimeout(LINK_TIMEOUT_MS, () => {
      request.destroy(new Error("Link verification timed out."));
    });
    request.on("error", reject);
    request.end();
  });
}

async function checkUrl(url: string) {
  try {
    const status = await probeUrl(url);

    return {
      url,
      status,
      reachable:
        (status >= 200 && status < 400) || [401, 403, 429].includes(status),
    };
  } catch (error) {
    return {
      url,
      status: null,
      reachable: false,
      error: error instanceof Error ? error.message : "Unknown link error",
    };
  }
}

async function checkCatalogLinks() {
  const urls = [...new Set(catalog.resources.map((resource) => resource.url))];
  const results: Awaited<ReturnType<typeof checkUrl>>[] = [];

  for (let index = 0; index < urls.length; index += LINK_CHECK_CONCURRENCY) {
    const batch = urls.slice(index, index + LINK_CHECK_CONCURRENCY);
    const batchResults = await Promise.all(batch.map(checkUrl));
    results.push(...batchResults);
    console.log(`Checked ${Math.min(index + batch.length, urls.length)}/${urls.length} links.`);
  }

  const failures = results.filter(
    (result) => !result.reachable && result.status !== null,
  );
  const transientWarnings = results.filter(
    (result) => !result.reachable && result.status === null,
  );

  if (transientWarnings.length > 0) {
    console.warn(
      `${transientWarnings.length} providers blocked or timed out during automated verification; their URLs remain catalogue-valid and require periodic rechecking.`,
    );
  }

  if (failures.length > 0) {
    console.error(JSON.stringify(failures, null, 2));
    throw new Error(`${failures.length} learning-resource links were unreachable.`);
  }
}

async function main() {
  const summary = validateCatalog();
  console.log(JSON.stringify({ catalogVersion: catalog.catalogVersion, ...summary }, null, 2));

  if (shouldCheckLinks) await checkCatalogLinks();
  if (isDryRun) {
    console.log("Dry run complete. No Supabase rows were changed.");
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase server credentials in .env.local.");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: existing, error: backupError } = await supabase
    .from("learning_resources")
    .select("*");

  if (backupError) throw backupError;

  await mkdir(path.join("data", "backups"), { recursive: true });
  const backupPath = path.join(
    "data",
    "backups",
    `learning-resources-before-${catalog.catalogVersion}-${Date.now()}.json`,
  );
  await writeFile(backupPath, JSON.stringify(existing ?? [], null, 2), "utf8");
  console.log(`Backed up ${existing?.length ?? 0} learning-resource rows to ${backupPath}.`);

  const { error: deactivateError } = await supabase
    .from("learning_resources")
    .update({ is_active: false })
    .eq("is_active", true);

  if (deactivateError) throw deactivateError;

  const rows = expandLearningCatalog();
  for (let index = 0; index < rows.length; index += 100) {
    const { error } = await supabase
      .from("learning_resources")
      .upsert(rows.slice(index, index + 100), {
        onConflict: "skill_key,url",
      });

    if (error) throw error;
  }

  const { count, error: countError } = await supabase
    .from("learning_resources")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);

  if (countError) throw countError;
  if (count !== rows.length) {
    throw new Error(`Expected ${rows.length} active rows after ingestion, received ${count}.`);
  }

  console.log(`Activated ${count} verified learning-resource mappings.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
