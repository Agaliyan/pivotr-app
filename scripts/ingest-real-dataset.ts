import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { pipeline } from "@xenova/transformers";

type SourcePosting = {
  posting_id: string;
  source_url: string;
  source_name: string;
  source_type: string;
  employer: string;
  original_title: string;
  location: string;
  posted_date_text: string;
  access_status: string;
  verification_status: string;
  evidence: string;
  extracted_skills: string[];
};

type RoleProfile = {
  job_id: string;
  profile_key: string;
  job_title: string;
  employer: string;
  industry_sector: string;
  role_family: string;
  specialization: string;
  seniority: "intern" | "trainee" | "junior" | "mid" | "senior";
  required_skills: string[];
  supporting_skills: string[];
  raw_description: string;
  source_count: number;
  source_posting_ids: string[];
  dataset_version: string;
  is_synthetic: false;
};

type EmbeddingOutput = { data: Iterable<number> };
type FeatureExtractor = (
  text: string,
  options: { pooling: "mean"; normalize: boolean },
) => Promise<EmbeddingOutput>;

const ROOT_DIR = process.cwd();
const SOURCES_FILE = path.join(ROOT_DIR, "data/processed/deduplicated_job_postings.json");
const PROFILES_FILE = path.join(ROOT_DIR, "data/processed/role_profiles.json");
const SUMMARY_FILE = path.join(ROOT_DIR, "data/processed/data_quality_summary.json");
const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const VECTOR_DIMENSIONS = 384;
const isDryRun = process.argv.includes("--dry-run");
const shouldActivate = process.argv.includes("--activate");

function toVectorLiteral(values: number[]) {
  return `[${values.join(",")}]`;
}

function embeddingInput(profile: RoleProfile) {
  return [
    `Role: ${profile.job_title}`,
    `Role family: ${profile.role_family}`,
    `Specialization: ${profile.specialization}`,
    `Seniority: ${profile.seniority}`,
    `Core skills: ${profile.required_skills.join(", ")}`,
    `Supporting skills: ${profile.supporting_skills.join(", ")}`,
    profile.raw_description,
  ].join("\n");
}

function assertStringArray(value: unknown, name: string): asserts value is string[] {
  if (!Array.isArray(value) || !value.length || !value.every((item) => typeof item === "string" && item.trim())) {
    throw new Error(`${name} must be a non-empty string array.`);
  }
}

function validateProfiles(value: unknown): asserts value is RoleProfile[] {
  if (!Array.isArray(value) || !value.length) throw new Error("Role profiles must be a non-empty array.");
  const ids = new Set<string>();
  const keys = new Set<string>();

  for (const [index, candidate] of value.entries()) {
    if (!candidate || typeof candidate !== "object") throw new Error(`Profile ${index} is invalid.`);
    const profile = candidate as Partial<RoleProfile>;
    if (!profile.job_id || !profile.profile_key || !profile.job_title || !profile.dataset_version) {
      throw new Error(`Profile ${index} is missing identity fields.`);
    }
    assertStringArray(profile.required_skills, `${profile.profile_key}.required_skills`);
    assertStringArray(profile.source_posting_ids, `${profile.profile_key}.source_posting_ids`);
    if (profile.required_skills.length > 5) throw new Error(`${profile.profile_key} exceeds five core skills.`);
    if (ids.has(profile.job_id) || keys.has(profile.profile_key)) throw new Error(`Duplicate profile ${profile.profile_key}.`);
    ids.add(profile.job_id);
    keys.add(profile.profile_key);
  }
}

async function readJson<T>(filePath: string) {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function main() {
  loadEnvConfig(ROOT_DIR);
  const sources = await readJson<SourcePosting[]>(SOURCES_FILE);
  const profilesValue = await readJson<unknown>(PROFILES_FILE);
  const summary = await readJson<{ dataset_version: string; active_verified_postings: number }>(SUMMARY_FILE);
  validateProfiles(profilesValue);
  const profiles = profilesValue;
  const datasetVersions = new Set(profiles.map(({ dataset_version }) => dataset_version));

  if (datasetVersions.size !== 1 || !datasetVersions.has(summary.dataset_version)) {
    throw new Error("Role profiles and quality summary use different dataset versions.");
  }

  const sourceIds = new Set(sources.map(({ posting_id }) => posting_id));
  for (const profile of profiles) {
    if (!profile.source_posting_ids.every((id) => sourceIds.has(id))) {
      throw new Error(`${profile.profile_key} references a missing source posting.`);
    }
  }

  console.log(`Validated ${sources.length} source postings and ${profiles.length} role profiles.`);
  console.log(`Loading local embedding model ${EMBEDDING_MODEL}.`);
  const extractor = (await pipeline("feature-extraction", EMBEDDING_MODEL)) as unknown as FeatureExtractor;
  const embeddedProfiles = [];

  for (const [index, profile] of profiles.entries()) {
    const output = await extractor(embeddingInput(profile), { pooling: "mean", normalize: true });
    const vector = Array.from(output.data, Number);
    if (vector.length !== VECTOR_DIMENSIONS) {
      throw new Error(`${profile.profile_key} produced ${vector.length} embedding dimensions.`);
    }
    embeddedProfiles.push({ ...profile, is_active: false, vector: toVectorLiteral(vector) });
    console.log(`[${index + 1}/${profiles.length}] Embedded ${profile.job_title}`);
  }

  if (isDryRun) {
    console.log(`Dry run passed for dataset ${summary.dataset_version}; Supabase was not modified.`);
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: existingRows, error: backupError } = await supabase.from("local_tech_jobs").select("*");
  if (backupError) throw new Error(`Unable to back up local_tech_jobs: ${backupError.message}`);
  const backupDirectory = path.join(ROOT_DIR, "data/backups");
  await mkdir(backupDirectory, { recursive: true });
  const backupName = `local_tech_jobs-before-${summary.dataset_version}-${Date.now()}.json`;
  await writeFile(path.join(backupDirectory, backupName), `${JSON.stringify(existingRows, null, 2)}\n`);
  console.log(`Backed up ${existingRows?.length ?? 0} existing role rows to data/backups/${backupName}.`);

  const sourceRows = sources.map((source) => ({
    ...source,
    dataset_version: summary.dataset_version,
    included_in_matching: source.verification_status === "verified_accessible",
    collected_at: new Date().toISOString(),
  }));
  const { error: sourceError } = await supabase
    .from("job_posting_sources")
    .upsert(sourceRows, { onConflict: "posting_id" });
  if (sourceError) throw new Error(`Source upsert failed: ${sourceError.message}`);

  const { error: profileError } = await supabase
    .from("local_tech_jobs")
    .upsert(embeddedProfiles, { onConflict: "job_id" });
  if (profileError) throw new Error(`Role-profile upsert failed: ${profileError.message}`);

  const { count, error: countError } = await supabase
    .from("local_tech_jobs")
    .select("job_id", { count: "exact", head: true })
    .eq("dataset_version", summary.dataset_version);
  if (countError) throw new Error(`Dataset verification failed: ${countError.message}`);
  if (count !== profiles.length) {
    throw new Error(`Expected ${profiles.length} profiles in Supabase, found ${count ?? 0}.`);
  }
  console.log(`Upserted and verified ${count} inactive role profiles.`);

  if (shouldActivate) {
    const { data, error } = await supabase.rpc("activate_job_dataset", {
      target_version: summary.dataset_version,
    });
    if (error) throw new Error(`Dataset activation failed: ${error.message}`);
    console.log(`Activated dataset ${summary.dataset_version}: ${JSON.stringify(data)}`);
  } else {
    console.log("Dataset remains inactive. Re-run with --activate after reviewing the ingestion report.");
  }

  const manifestHash = createHash("sha256")
    .update(JSON.stringify({ summary, profileIds: profiles.map(({ job_id }) => job_id) }))
    .digest("hex");
  console.log(`Dataset manifest SHA-256: ${manifestHash}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
