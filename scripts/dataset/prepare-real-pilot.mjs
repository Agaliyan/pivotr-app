import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const RAW_FILE = path.join(ROOT_DIR, "data/raw/sri_lanka_tech_job_postings.json");
const ALIASES_FILE = path.join(ROOT_DIR, "data/processed/skill_aliases.json");
const RULES_FILE = path.join(ROOT_DIR, "data/processed/title_role_normalization_rules.json");
const PROCESSED_DIR = path.join(ROOT_DIR, "data/processed");
const DEDUPED_FILE = path.join(PROCESSED_DIR, "deduplicated_job_postings.json");
const PROFILES_FILE = path.join(PROCESSED_DIR, "normalized_role_profiles.json");
const SUMMARY_FILE = path.join(PROCESSED_DIR, "data_quality_summary.json");
const REPORT_FILE = path.join(PROCESSED_DIR, "data_quality_report.md");

const REQUIRED_RECORD_FIELDS = [
  "posting_id",
  "source_url",
  "source_name",
  "source_type",
  "employer",
  "original_title",
  "location",
  "posted_date_text",
  "access_status",
  "verification_status",
  "evidence",
  "extracted_skills",
];

const EXCLUDED_SOURCES = [
  {
    source: "LinkedIn public job result pages",
    reason:
      "Search snippets were visible, but full source evidence commonly depends on LinkedIn page behaviour and was not used as verified posting evidence.",
  },
  {
    source: "TopJobs search results",
    reason:
      "Direct usable job-detail pages were not consistently available through public indexed access during collection.",
  },
  {
    source: "Company/ATS pages requiring login, email verification, CAPTCHA, or empty Workday render output",
    reason:
      "Skipped or marked partial because evidence could not be independently verified without relying on restricted interactive flows.",
  },
];

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeText(value) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function validateRequiredFields(record, index) {
  for (const field of REQUIRED_RECORD_FIELDS) {
    if (!(field in record)) {
      throw new Error(`Record ${index} is missing required field: ${field}`);
    }
  }

  for (const field of REQUIRED_RECORD_FIELDS.filter((field) => field !== "extracted_skills")) {
    if (typeof record[field] !== "string" || !record[field].trim()) {
      throw new Error(`Record ${record.posting_id ?? index} has invalid string field: ${field}`);
    }
  }

  if (!Array.isArray(record.extracted_skills) || record.extracted_skills.length === 0) {
    throw new Error(`Record ${record.posting_id ?? index} must include extracted_skills.`);
  }

  if (!record.extracted_skills.every((skill) => typeof skill === "string" && skill.trim())) {
    throw new Error(`Record ${record.posting_id ?? index} has invalid extracted_skills values.`);
  }
}

function findMatchingAlias(skill, aliases, evidenceText) {
  const normalizedEvidence = normalizeText(evidenceText);
  const candidates = aliases[skill];

  if (!candidates) {
    throw new Error(`Unknown canonical skill "${skill}". Add it to ${ALIASES_FILE}.`);
  }

  return candidates.find((alias) => normalizedEvidence.includes(normalizeText(alias))) ?? null;
}

function inferSeniority(title, rules) {
  const normalizedTitle = normalizeText(title);
  const precedence = ["senior", "intern", "junior", "mid"];

  for (const seniority of precedence) {
    const rule = rules.seniority_rules.find((candidate) => candidate.seniority === seniority);

    if (rule?.patterns.some((pattern) => normalizedTitle.includes(normalizeText(pattern)))) {
      return seniority;
    }
  }

  return "unspecified";
}

function inferRoleFamily(title, skills, rules) {
  const normalizedTitle = normalizeText(title);
  const skillSet = new Set(skills);

  if (
    /\b(ai|ai\/ml|machine learning|data|analytics|bi)\b/i.test(title) ||
    skillSet.has("Machine Learning") ||
    skillSet.has("ETL") ||
    skillSet.has("Power BI")
  ) {
    return "Data/BI/AI";
  }

  if (
    /\b(qa|quality assurance|security|cyber|soc)\b/i.test(title) ||
    skillSet.has("SIEM") ||
    skillSet.has("Security Monitoring")
  ) {
    return "QA/Cybersecurity";
  }

  if (
    /\b(devops|site reliability|infrastructure|platform|technical support|it executive)\b/i.test(title)
  ) {
    return "Cloud/DevOps/Infrastructure/Support";
  }

  if (/\b(ui|ux|designer|business analyst|product)\b/i.test(title)) {
    return "UI/UX/Business Analysis/Product";
  }

  const matchedRule = rules.role_family_rules.find((rule) =>
    rule.patterns.some((pattern) => normalizedTitle.includes(normalizeText(pattern))),
  );

  return matchedRule?.role_family ?? "Software Engineering";
}

function categoryForRoleFamily(roleFamily, rules) {
  const rule = rules.category_rules.find((candidate) => candidate.role_families.includes(roleFamily));
  return rule?.category ?? "Software/Web/Mobile";
}

function canonicalTitle(title, roleFamily, seniority) {
  const seniorityPrefix =
    seniority === "intern"
      ? "Intern "
      : seniority === "junior"
        ? "Associate "
        : seniority === "senior"
          ? "Senior "
          : "";

  if (roleFamily === "Mobile Engineering") {
    return `${seniorityPrefix}Mobile Engineer`.trim();
  }

  if (roleFamily === "Data/BI/AI") {
    return `${seniorityPrefix}Data/AI Engineer`.trim();
  }

  if (roleFamily === "QA/Cybersecurity") {
    return title.toLowerCase().includes("security") || title.toLowerCase().includes("soc")
      ? `${seniorityPrefix}Security Engineer`.trim()
      : `${seniorityPrefix}QA Engineer`.trim();
  }

  if (roleFamily === "Cloud/DevOps/Infrastructure/Support") {
    return title.toLowerCase().includes("support") || title.toLowerCase().includes("it executive")
      ? `${seniorityPrefix}Technical Support Engineer`.trim()
      : `${seniorityPrefix}DevOps/Infrastructure Engineer`.trim();
  }

  if (roleFamily === "UI/UX/Business Analysis/Product") {
    return title.toLowerCase().includes("analyst")
      ? `${seniorityPrefix}Business Analyst`.trim()
      : `${seniorityPrefix}UI/UX Designer`.trim();
  }

  return `${seniorityPrefix}Software Engineer`.trim();
}

function countBy(records, key) {
  return records.reduce((counts, record) => {
    const value = record[key] ?? "unknown";
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
}

function buildMarkdownReport(summary) {
  const sourceMix = Object.entries(summary.source_mix)
    .map(([source, count]) => `- ${source}: ${count}`)
    .join("\n");
  const categoryBalance = Object.entries(summary.category_balance)
    .map(([category, count]) => `- ${category}: ${count}`)
    .join("\n");
  const seniorityBalance = Object.entries(summary.seniority_balance)
    .map(([seniority, count]) => `- ${seniority}: ${count}`)
    .join("\n");
  const excluded = summary.excluded_sources
    .map((item) => `- ${item.source}: ${item.reason}`)
    .join("\n");

  return `# Pivotr Real Sri Lankan Technology Job Dataset Pilot

Generated: ${summary.generated_at}

## Scope

This pilot contains ${summary.usable_postings} usable public Sri Lankan technology job advertisements out of a target of ${summary.target_usable_postings}. It is a real-data pilot and is separate from \`pivotr_seed_dataset_colombo.json\`, which remains a synthetic test fixture.

No Supabase ingestion was run. Employer names are preserved only in raw evidence for provenance; normalized searchable profiles link back to posting IDs and source URLs.

## Source Mix

${sourceMix}

## Category Balance

${categoryBalance}

## Seniority Balance

${seniorityBalance}

## Deduplication

- Duplicate source URLs found: ${summary.duplicates.duplicate_source_urls}
- Duplicate content hashes found: ${summary.duplicates.duplicate_content_hashes}
- Deduplication keys: stable source URL and SHA-256 hash of source URL, title, employer, location and captured evidence text.

## Excluded Or Limited Sources

${excluded}

## Limitations

- Several records have relative posted-date text because the source page exposed a relative date rather than an absolute date.
- Records marked \`verified_accessible_stale\`, \`verified_accessible_expired\`, or \`partially_verified_indexed_evidence\` should be reviewed before production ingestion.
- Skill extraction is conservative: only skills with alias evidence in the captured source evidence are included.
- This preparation step does not generate embeddings and does not write to Supabase production data.
`;
}

function main() {
  mkdirSync(PROCESSED_DIR, { recursive: true });

  const rawDataset = readJson(RAW_FILE);
  const aliases = readJson(ALIASES_FILE).aliases;
  const rules = readJson(RULES_FILE);

  if (!Array.isArray(rawDataset.records)) {
    throw new Error("Raw dataset must contain a records array.");
  }

  const seenIds = new Set();
  const seenUrls = new Map();
  const seenHashes = new Map();
  const dedupedPostings = [];
  const profiles = [];

  rawDataset.records.forEach((record, index) => {
    validateRequiredFields(record, index);

    if (seenIds.has(record.posting_id)) {
      throw new Error(`Duplicate posting_id: ${record.posting_id}`);
    }
    seenIds.add(record.posting_id);

    const normalizedUrl = record.source_url.trim().toLowerCase();
    seenUrls.set(normalizedUrl, [...(seenUrls.get(normalizedUrl) ?? []), record.posting_id]);

    const supportedSkills = [...new Set(record.extracted_skills)].sort().map((skill) => {
      const matchedAlias = findMatchingAlias(skill, aliases, record.evidence);

      if (!matchedAlias) {
        throw new Error(
          `Skill "${skill}" for ${record.posting_id} is not supported by captured evidence.`,
        );
      }

      return {
        skill,
        matched_alias: matchedAlias,
        evidence_posting_ids: [record.posting_id],
      };
    });

    const hashInput = stableStringify({
      source_url: record.source_url,
      employer: record.employer,
      original_title: record.original_title,
      location: record.location,
      evidence: record.evidence,
    });
    const contentHash = sha256(hashInput);
    seenHashes.set(contentHash, [...(seenHashes.get(contentHash) ?? []), record.posting_id]);

    const roleFamily = inferRoleFamily(
      record.original_title,
      supportedSkills.map((skill) => skill.skill),
      rules,
    );
    const seniority = inferSeniority(record.original_title, rules);
    const category = categoryForRoleFamily(roleFamily, rules);

    dedupedPostings.push({
      ...record,
      content_hash_sha256: contentHash,
    });

    profiles.push({
      profile_id: `profile-${record.posting_id}`,
      canonical_title: canonicalTitle(record.original_title, roleFamily, seniority),
      original_title: record.original_title,
      role_family: roleFamily,
      category,
      seniority,
      location_scope: record.location,
      source_posting_ids: [record.posting_id],
      source_urls: [record.source_url],
      supported_skills: supportedSkills,
      uncertainty_flags:
        record.verification_status === "verified_accessible"
          ? []
          : [`source_status:${record.verification_status}`],
      excluded_from_matching: record.verification_status.includes("partial"),
      matching_notes:
        record.verification_status.includes("partial")
          ? "Keep out of production matching until a reviewer verifies the full source page."
          : "Skills are limited to captured source evidence aliases.",
    });
  });

  const duplicateSourceUrls = [...seenUrls.values()].filter((ids) => ids.length > 1);
  const duplicateContentHashes = [...seenHashes.values()].filter((ids) => ids.length > 1);

  if (duplicateSourceUrls.length > 0 || duplicateContentHashes.length > 0) {
    throw new Error(
      `Duplicate records found. URLs: ${JSON.stringify(
        duplicateSourceUrls,
      )}; hashes: ${JSON.stringify(duplicateContentHashes)}`,
    );
  }

  const activeProfiles = profiles.filter((profile) => !profile.excluded_from_matching);
  const summary = {
    generated_at: new Date().toISOString(),
    dataset_id: rawDataset.metadata.dataset_id,
    target_usable_postings: rawDataset.metadata.target_usable_postings,
    raw_records: rawDataset.records.length,
    usable_postings: dedupedPostings.length,
    searchable_profiles: profiles.length,
    excluded_from_matching_profiles: profiles.length - activeProfiles.length,
    source_mix: countBy(dedupedPostings, "source_type"),
    source_name_mix: countBy(dedupedPostings, "source_name"),
    category_balance: countBy(profiles, "category"),
    seniority_balance: countBy(profiles, "seniority"),
    verification_status_balance: countBy(dedupedPostings, "verification_status"),
    duplicates: {
      duplicate_source_urls: duplicateSourceUrls.length,
      duplicate_content_hashes: duplicateContentHashes.length,
    },
    excluded_sources: EXCLUDED_SOURCES,
    synthetic_fixture_notice: rawDataset.metadata.synthetic_fixture_notice,
  };

  writeFileSync(DEDUPED_FILE, `${JSON.stringify(dedupedPostings, null, 2)}\n`);
  writeFileSync(PROFILES_FILE, `${JSON.stringify(profiles, null, 2)}\n`);
  writeFileSync(SUMMARY_FILE, `${JSON.stringify(summary, null, 2)}\n`);
  writeFileSync(REPORT_FILE, buildMarkdownReport(summary));

  console.log(`Raw records: ${summary.raw_records}`);
  console.log(`Deduplicated postings: ${summary.usable_postings}`);
  console.log(`Normalized profiles: ${summary.searchable_profiles}`);
  console.log(`Excluded from matching: ${summary.excluded_from_matching_profiles}`);
  console.log(`Duplicate source URLs: ${summary.duplicates.duplicate_source_urls}`);
  console.log(`Duplicate content hashes: ${summary.duplicates.duplicate_content_hashes}`);
  console.log(`Wrote ${path.relative(ROOT_DIR, DEDUPED_FILE)}`);
  console.log(`Wrote ${path.relative(ROOT_DIR, PROFILES_FILE)}`);
  console.log(`Wrote ${path.relative(ROOT_DIR, SUMMARY_FILE)}`);
  console.log(`Wrote ${path.relative(ROOT_DIR, REPORT_FILE)}`);
}

main();
