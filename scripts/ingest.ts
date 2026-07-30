import { createClient } from "@supabase/supabase-js";
import { pipeline } from "@xenova/transformers";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

type SeedJob = {
  job_id: string;
  job_title: string;
  employer: string;
  industry_sector: string;
  required_skills: string[];
  raw_description: string;
};

type LocalTechJobInsert = SeedJob & {
  vector: string;
};

const ROOT_DIR = process.cwd();
const DEFAULT_SEED_FILE = "pivotr_seed_dataset_colombo.json";
const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const EXPECTED_VECTOR_DIMENSIONS = 384;

function loadEnvFile(filePath: string) {
  if (!existsSync(filePath)) {
    return;
  }

  const fileContents = readFileSync(filePath, "utf8");

  for (const line of fileContents.split(/\r?\n/)) {
    const trimmedLine = line.trim();

    if (!trimmedLine || trimmedLine.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmedLine.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmedLine.slice(0, separatorIndex).trim();
    const value = trimmedLine.slice(separatorIndex + 1).trim();

    process.env[key] ??= value;
  }
}

function assertSeedJob(value: unknown, index: number): asserts value is SeedJob {
  if (!value || typeof value !== "object") {
    throw new Error(`Invalid job at index ${index}: expected an object.`);
  }

  const job = value as Partial<SeedJob>;

  if (
    typeof job.job_id !== "string" ||
    typeof job.job_title !== "string" ||
    typeof job.employer !== "string" ||
    typeof job.industry_sector !== "string" ||
    !Array.isArray(job.required_skills) ||
    !job.required_skills.every((skill) => typeof skill === "string") ||
    typeof job.raw_description !== "string"
  ) {
    throw new Error(`Invalid job at index ${index}: schema mismatch.`);
  }
}

function buildEmbeddingInput(job: SeedJob) {
  return [
    `Job Title: ${job.job_title}`,
    `Employer: ${job.employer}`,
    `Industry Sector: ${job.industry_sector}`,
    `Required Skills: ${job.required_skills.join(", ")}`,
    `Description: ${job.raw_description}`,
  ].join("\n");
}

function toPgVector(vector: number[]) {
  return `[${vector.join(",")}]`;
}

async function readSeedJobs(seedFilePath: string) {
  const rawSeedData = await readFile(seedFilePath, "utf8");
  const parsedSeedData: unknown = JSON.parse(rawSeedData);

  if (!Array.isArray(parsedSeedData)) {
    throw new Error("Seed dataset must be a JSON array.");
  }

  parsedSeedData.forEach(assertSeedJob);

  return parsedSeedData;
}

async function main() {
  loadEnvFile(path.join(ROOT_DIR, ".env.local"));

  const seedFileName = process.argv[2] ?? DEFAULT_SEED_FILE;
  const seedFilePath = path.resolve(ROOT_DIR, seedFileName);
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!existsSync(seedFilePath)) {
    throw new Error(`Seed file not found: ${seedFilePath}`);
  }

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Missing Supabase credentials. Set NEXT_PUBLIC_SUPABASE_URL and either SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }

  const jobs = await readSeedJobs(seedFilePath);
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  console.log(`Loaded ${jobs.length} jobs from ${path.basename(seedFilePath)}.`);
  console.log(`Loading embedding model: ${EMBEDDING_MODEL}`);

  const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL);
  const rows: LocalTechJobInsert[] = [];

  for (const [index, job] of jobs.entries()) {
    const embeddingInput = buildEmbeddingInput(job);
    const output = await extractor(embeddingInput, {
      pooling: "mean",
      normalize: true,
    });
    const vector = Array.from(output.data, Number);

    if (vector.length !== EXPECTED_VECTOR_DIMENSIONS) {
      throw new Error(
        `Expected ${EXPECTED_VECTOR_DIMENSIONS} dimensions for ${job.job_id}, received ${vector.length}.`,
      );
    }

    rows.push({
      job_id: job.job_id,
      job_title: job.job_title,
      employer: job.employer,
      industry_sector: job.industry_sector,
      required_skills: job.required_skills,
      raw_description: job.raw_description,
      vector: toPgVector(vector),
    });

    console.log(
      `[${index + 1}/${jobs.length}] Embedded: ${job.job_title} - ${job.employer}`,
    );
  }

  const { error } = await supabase.from("local_tech_jobs").insert(rows);

  if (error) {
    throw new Error(`Supabase insert failed: ${error.message}`);
  }

  console.log(`Inserted ${rows.length} jobs into local_tech_jobs.`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Ingestion failed: ${message}`);
  process.exit(1);
});
