import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = process.cwd();
const DATASET_VERSION = "real-sl-tech-2026-08-23-v1";
const BASE_FILE = path.join(ROOT_DIR, "data/raw/sri_lanka_tech_job_postings.json");
const ADDITIONS_FILE = path.join(
  ROOT_DIR,
  "data/raw/sri_lanka_tech_job_postings_entry_level_additions.json",
);
const ALIASES_FILE = path.join(ROOT_DIR, "data/processed/skill_aliases.json");
const OUTPUT_DIR = path.join(ROOT_DIR, "data/processed");
const ACTIVE_STATUS = "verified_accessible";
const MAX_CORE_SKILLS = 5;
const MAX_SUPPORTING_SKILLS = 7;

const REQUIRED_FIELDS = [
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

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function normalized(value) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function slug(value) {
  return normalized(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function validatePosting(posting, index, aliases) {
  for (const field of REQUIRED_FIELDS) {
    if (!(field in posting)) {
      throw new Error(`Record ${index} is missing ${field}.`);
    }
  }

  for (const field of REQUIRED_FIELDS.filter((field) => field !== "extracted_skills")) {
    if (typeof posting[field] !== "string" || !posting[field].trim()) {
      throw new Error(`${posting.posting_id ?? index} has invalid ${field}.`);
    }
  }

  if (!Array.isArray(posting.extracted_skills) || posting.extracted_skills.length === 0) {
    throw new Error(`${posting.posting_id} must include extracted skills.`);
  }

  const evidence = normalized(posting.evidence);

  for (const skill of posting.extracted_skills) {
    const supportedAliases = aliases[skill];

    if (!supportedAliases) {
      throw new Error(`${posting.posting_id} uses unknown canonical skill ${skill}.`);
    }

    if (!supportedAliases.some((alias) => evidence.includes(normalized(alias)))) {
      throw new Error(`${posting.posting_id} has no evidence for ${skill}.`);
    }
  }
}

function inferSeniority(title) {
  const value = normalized(title);

  if (/\b(senior|lead|manager|architect|principal|staff)\b/.test(value)) return "senior";
  if (/\b(intern|internship)\b/.test(value)) return "intern";
  if (/\b(trainee|graduate|fresher)\b/.test(value)) return "trainee";
  if (/\b(junior|associate)\b/.test(value)) return "junior";
  return "mid";
}

function hasAny(skills, expected) {
  const available = new Set(skills);
  return expected.some((skill) => available.has(skill));
}

function classifySpecialization(title, skills) {
  const value = normalized(title);

  if (/\b(soc|security|cyber|compliance officer)\b/.test(value)) return "cybersecurity";
  if (/\b(quality assurance|quality engineer|\bqa\b)\b/.test(value)) return "quality-assurance";
  if (/\b(ui|ux|designer)\b/.test(value) && !/developer/.test(value)) return "ui-ux-design";
  if (/business analyst/.test(value)) return "business-analysis";
  if (/implementation consultant/.test(value)) return "implementation-consulting";
  if (/systems engineer|technical support|it executive/.test(value)) return "technical-support";
  if (/data engineer/.test(value)) return "data-engineering";
  if (/ai\/ml|machine learning/.test(value)) return "machine-learning";
  if (/devops|site reliability|platform infrastructure/.test(value)) return "devops-sre";
  if (/react native/.test(value)) return "mobile-react-native";
  if (/ios platform/.test(value) || hasAny(skills, ["Swift", "SwiftUI", "UIKit"])) {
    return "mobile-ios";
  }
  if (/mobile/.test(value) && hasAny(skills, ["Flutter", "Dart"])) return "mobile-flutter";
  if (/mobile/.test(value)) return "mobile-engineering";
  if (/automation engineer \(seo\)/.test(value)) return "workflow-automation";
  if (/shopify/.test(value)) return "commerce-web-development";
  if (/frontend/.test(value)) return "frontend-web";
  if (/web developers/.test(value)) return "web-development";
  if (/full.?stack/.test(value)) {
    if (hasAny(skills, [".NET", "C#"])) return "full-stack-dotnet";
    if (hasAny(skills, ["Java", "Spring Boot"])) return "full-stack-java";
    return "full-stack-web";
  }
  if (/c\+\+/.test(value)) return "backend-cpp";
  if (/golang|\bgo\b/.test(value)) return "backend-go";
  if (/java/.test(value) || hasAny(skills, ["Spring Boot"])) return "backend-java";
  if (/\.net|c#/.test(value)) return "backend-dotnet";
  if (/python/.test(value)) return "backend-python";
  if (/geospatial software engineering/.test(value)) return "geospatial-software";
  if (/software engineer/.test(value)) return "general-software-engineering";
  if (hasAny(skills, ["React", "Angular", "Next.js"]) && !hasAny(skills, [".NET", "C#"])) {
    return "frontend-web";
  }
  return "general-software-engineering";
}

const SPECIALIZATION_DETAILS = {
  "backend-cpp": ["Software Engineering", "Backend Engineer - C++"],
  "backend-dotnet": ["Software Engineering", "Backend Engineer - .NET"],
  "backend-go": ["Software Engineering", "Backend Engineer - Go"],
  "backend-java": ["Software Engineering", "Backend Engineer - Java"],
  "backend-python": ["Software Engineering", "Backend Engineer - Python"],
  "business-analysis": ["Business Analysis and Product", "Business Analyst"],
  "commerce-web-development": ["Software Engineering", "Commerce Web Developer"],
  cybersecurity: ["Cybersecurity", "Security Engineer"],
  "data-engineering": ["Data and AI", "Data Engineer"],
  "devops-sre": ["Cloud and Infrastructure", "DevOps and Reliability Engineer"],
  "frontend-web": ["Software Engineering", "Frontend Engineer"],
  "full-stack-dotnet": ["Software Engineering", "Full-Stack Engineer - .NET"],
  "full-stack-java": ["Software Engineering", "Full-Stack Engineer - Java"],
  "full-stack-web": ["Software Engineering", "Full-Stack Web Engineer"],
  "geospatial-software": ["Software Engineering", "Geospatial Software Engineer"],
  "general-software-engineering": ["Software Engineering", "Software Engineer"],
  "implementation-consulting": ["Implementation and Support", "Implementation Consultant"],
  "machine-learning": ["Data and AI", "Machine Learning Engineer"],
  "mobile-engineering": ["Software Engineering", "Mobile Engineer"],
  "mobile-flutter": ["Software Engineering", "Mobile Engineer - Flutter"],
  "mobile-ios": ["Software Engineering", "Mobile Engineer - iOS"],
  "mobile-react-native": ["Software Engineering", "Mobile Engineer - React Native"],
  "quality-assurance": ["Quality Assurance", "Quality Assurance Engineer"],
  "technical-support": ["Implementation and Support", "Systems Support Engineer"],
  "ui-ux-design": ["Design", "UI/UX Designer"],
  "workflow-automation": ["Software Engineering", "Workflow Automation Engineer"],
  "web-development": ["Software Engineering", "Web Developer"],
};

const SENIORITY_PREFIX = {
  intern: "Intern",
  trainee: "Trainee",
  junior: "Associate",
  mid: "",
  senior: "Senior",
};

function aggregateSkills(postings) {
  const stats = new Map();

  for (const posting of postings) {
    posting.extracted_skills.forEach((skill, index) => {
      const current = stats.get(skill) ?? { count: 0, positionTotal: 0 };
      current.count += 1;
      current.positionTotal += index;
      stats.set(skill, current);
    });
  }

  const ranked = [...stats.entries()].sort((left, right) => {
    const countDifference = right[1].count - left[1].count;
    if (countDifference) return countDifference;
    const leftAverage = left[1].positionTotal / left[1].count;
    const rightAverage = right[1].positionTotal / right[1].count;
    return leftAverage - rightAverage || left[0].localeCompare(right[0]);
  });
  const minimumCoreFrequency = postings.length > 1 ? Math.floor(postings.length / 2) + 1 : 1;
  const frequent = ranked.filter(([, stats]) => stats.count >= minimumCoreFrequency);
  const corePool = frequent.length > 0 ? frequent : ranked.slice(0, 1);
  const coreSkills = corePool.slice(0, MAX_CORE_SKILLS).map(([skill]) => skill);
  const coreSet = new Set(coreSkills);
  const supportingSkills = ranked
    .filter(([skill]) => !coreSet.has(skill))
    .slice(0, MAX_SUPPORTING_SKILLS)
    .map(([skill]) => skill);

  return { coreSkills, supportingSkills };
}

function buildProfiles(activePostings) {
  const clusters = new Map();

  for (const posting of activePostings) {
    const seniority = inferSeniority(posting.original_title);
    const specialization = classifySpecialization(posting.original_title, posting.extracted_skills);
    const key = `${specialization}:${seniority}`;
    clusters.set(key, [...(clusters.get(key) ?? []), posting]);
  }

  return [...clusters.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([profileKey, postings]) => {
      const [specialization, seniority] = profileKey.split(":");
      const [roleFamily, baseTitle] = SPECIALIZATION_DETAILS[specialization];
      const prefix = SENIORITY_PREFIX[seniority];
      const jobTitle = `${prefix} ${baseTitle}`.trim();
      const { coreSkills, supportingSkills } = aggregateSkills(postings);
      const sourcePostingIds = postings.map(({ posting_id }) => posting_id).sort();
      const descriptionParts = [
        `${jobTitle} employer-neutral role profile for the Sri Lankan technology market.`,
        `Core skills: ${coreSkills.join(", ")}.`,
      ];

      if (supportingSkills.length) {
        descriptionParts.push(`Supporting skills: ${supportingSkills.join(", ")}.`);
      }
      descriptionParts.push(`Grounded in ${postings.length} verified public posting${postings.length === 1 ? "" : "s"}.`);

      return {
        job_id: `role-${DATASET_VERSION}-${slug(profileKey)}`,
        profile_key: profileKey,
        job_title: jobTitle,
        employer: "Employer-neutral market profile",
        industry_sector: "Sri Lankan technology market",
        role_family: roleFamily,
        specialization,
        seniority,
        required_skills: coreSkills,
        supporting_skills: supportingSkills,
        raw_description: descriptionParts.join(" "),
        source_count: postings.length,
        source_posting_ids: sourcePostingIds,
        dataset_version: DATASET_VERSION,
        is_active: true,
        is_synthetic: false,
      };
    });
}

function validateProfiles(profiles, activeIds) {
  const keys = new Set();

  for (const profile of profiles) {
    if (keys.has(profile.profile_key)) throw new Error(`Duplicate profile ${profile.profile_key}.`);
    keys.add(profile.profile_key);
    if (!profile.required_skills.length || profile.required_skills.length > MAX_CORE_SKILLS) {
      throw new Error(`${profile.profile_key} has an invalid core-skill count.`);
    }
    if (!profile.source_posting_ids.every((id) => activeIds.has(id))) {
      throw new Error(`${profile.profile_key} references inactive source evidence.`);
    }
    if (/\b(?:wso2|virtusa|sysco|applova|enhanzer|tech one)\b/i.test(profile.raw_description)) {
      throw new Error(`${profile.profile_key} leaks employer information.`);
    }
  }
}

function writeOutputs(allPostings, activePostings, profiles, metadata) {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const excluded = allPostings.filter((posting) => posting.verification_status !== ACTIVE_STATUS);
  const profileCounts = Object.fromEntries(
    Object.entries(
      profiles.reduce((counts, profile) => {
        counts[profile.role_family] = (counts[profile.role_family] ?? 0) + 1;
        return counts;
      }, {}),
    ).sort(([left], [right]) => left.localeCompare(right)),
  );
  const seniorityCounts = profiles.reduce((counts, profile) => {
    counts[profile.seniority] = (counts[profile.seniority] ?? 0) + 1;
    return counts;
  }, {});
  const summary = {
    generated_at: new Date().toISOString(),
    dataset_version: DATASET_VERSION,
    source_dataset_ids: metadata,
    collected_postings: allPostings.length,
    active_verified_postings: activePostings.length,
    excluded_stale_or_expired_postings: excluded.length,
    employer_neutral_role_profiles: profiles.length,
    active_entry_profiles: profiles.filter((profile) =>
      ["intern", "trainee", "junior"].includes(profile.seniority),
    ).length,
    role_family_profile_balance: profileCounts,
    seniority_profile_balance: seniorityCounts,
    duplicate_source_urls: 0,
    duplicate_content_hashes: 0,
  };
  const traceability = profiles.map((profile) => ({
    job_id: profile.job_id,
    profile_key: profile.profile_key,
    source_posting_ids: profile.source_posting_ids,
  }));
  const report = `# Pivotr Real Dataset Quality Report

Generated: ${summary.generated_at}

## Production Scope

- Collected real postings: ${summary.collected_postings}
- Active verified postings: ${summary.active_verified_postings}
- Stale or expired postings retained only as evidence: ${summary.excluded_stale_or_expired_postings}
- Employer-neutral role profiles: ${summary.employer_neutral_role_profiles}
- Entry-level role profiles: ${summary.active_entry_profiles}
- Duplicate source URLs: 0
- Duplicate content hashes: 0

## Architecture

Raw advertisements preserve source, employer, location and evidence internally. Matching uses deterministic employer-neutral archetypes grouped by specialization and seniority. Core skills are supported by the source postings linked in \`source_role_traceability.json\`.

## Important Limitation

This is a 54-posting pilot, not a live job-board mirror. It represents observed Sri Lankan market requirements at collection time. Foundation pathways remain distinct from immediate job-readiness claims.
`;

  writeFileSync(path.join(OUTPUT_DIR, "deduplicated_job_postings.json"), `${JSON.stringify(allPostings, null, 2)}\n`);
  writeFileSync(path.join(OUTPUT_DIR, "excluded_job_postings.json"), `${JSON.stringify(excluded, null, 2)}\n`);
  writeFileSync(path.join(OUTPUT_DIR, "role_profiles.json"), `${JSON.stringify(profiles, null, 2)}\n`);
  writeFileSync(path.join(OUTPUT_DIR, "source_role_traceability.json"), `${JSON.stringify(traceability, null, 2)}\n`);
  writeFileSync(path.join(OUTPUT_DIR, "data_quality_summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  writeFileSync(path.join(OUTPUT_DIR, "data_quality_report.md"), report);
  return summary;
}

export function buildDataset() {
  const base = readJson(BASE_FILE);
  const additions = readJson(ADDITIONS_FILE);
  const aliases = readJson(ALIASES_FILE).aliases;
  const allPostings = [...base.records, ...additions.records];
  const ids = new Set();
  const urls = new Set();
  const hashes = new Set();

  allPostings.forEach((posting, index) => {
    validatePosting(posting, index, aliases);
    const urlKey = normalized(posting.source_url);
    const hash = sha256(
      JSON.stringify({
        source_url: urlKey,
        original_title: normalized(posting.original_title),
        employer: normalized(posting.employer),
        evidence: normalized(posting.evidence),
      }),
    );

    if (ids.has(posting.posting_id)) throw new Error(`Duplicate ID ${posting.posting_id}.`);
    if (urls.has(urlKey)) throw new Error(`Duplicate URL ${posting.source_url}.`);
    if (hashes.has(hash)) throw new Error(`Duplicate content for ${posting.posting_id}.`);
    ids.add(posting.posting_id);
    urls.add(urlKey);
    hashes.add(hash);
  });

  const activePostings = allPostings.filter(
    (posting) => posting.verification_status === ACTIVE_STATUS,
  );
  const profiles = buildProfiles(activePostings);
  validateProfiles(profiles, new Set(activePostings.map(({ posting_id }) => posting_id)));
  const summary = writeOutputs(allPostings, activePostings, profiles, [
    base.metadata.dataset_id,
    additions.metadata.dataset_id,
  ]);

  return { allPostings, activePostings, profiles, summary };
}

const executedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";

if (executedFile === fileURLToPath(import.meta.url)) {
  const { summary } = buildDataset();
  console.log(JSON.stringify(summary, null, 2));
}
