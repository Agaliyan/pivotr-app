import type {
  CoveredSkill,
  GapPath,
  RoadmapAnalysis,
} from "./adapter";

export type ValidatedRoadmap = Omit<RoadmapAnalysis, "transferableSkills">;

const PROFICIENCY_QUALIFIERS = [
  "basic",
  "beginner",
  "novice",
  "introductory",
  "intermediate",
  "advanced",
] as const;
const LOWER_PROFICIENCY_QUALIFIERS = PROFICIENCY_QUALIFIERS.slice(0, 4);

function canonicalKey(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

const EQUIVALENT_SKILL_GROUPS = [
  ["React", "React.js", "ReactJS"],
  ["Node", "Node.js", "NodeJS"],
  ["Express", "Express.js", "ExpressJS"],
  ["Vue", "Vue.js", "VueJS"],
  ["Next", "Next.js", "NextJS"],
  ["Nuxt", "Nuxt.js", "NuxtJS"],
  ["PostgreSQL", "Postgres"],
  [
    "REST API",
    "REST APIs",
    "RESTful API",
    "RESTful APIs",
    "REST API Development",
    "RESTful API Development",
  ],
  ["HTML/CSS", "HTML and CSS", "HTML & CSS"],
  ["AWS", "Amazon Web Services"],
  ["GCP", "Google Cloud Platform"],
] as const;

const EQUIVALENT_SKILL_KEYS = new Map<string, string>();

for (const [groupIndex, group] of EQUIVALENT_SKILL_GROUPS.entries()) {
  for (const skill of group) {
    EQUIVALENT_SKILL_KEYS.set(canonicalKey(skill), `group:${groupIndex}`);
  }
}

function comparableSkillKey(value: string) {
  const key = canonicalKey(value);
  return EQUIVALENT_SKILL_KEYS.get(key) ?? key;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function skillPhrasePattern(skill: string) {
  return skill
    .split(/\s*\/\s*/)
    .map((part) => escapeRegExp(part.trim()).replace(/\s+/g, "\\s+"))
    .join("\\s*(?:\\/|and)\\s*");
}

function capitalize(value: string) {
  return `${value.charAt(0).toUpperCase()}${value.slice(1).toLowerCase()}`;
}

function uniqueStrings(values: string[]) {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const value of values) {
    const trimmed = value.trim();
    const key = canonicalKey(trimmed);

    if (!trimmed || seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(trimmed);
  }

  return unique;
}

export function preserveProficiencyQualifiers(
  userBio: string,
  extractedSkills: string[],
) {
  const qualifierPattern = PROFICIENCY_QUALIFIERS.join("|");

  return uniqueStrings(
    extractedSkills.map((skill) => {
      const trimmedSkill = skill.trim();
      const existingQualifier = trimmedSkill.match(
        new RegExp(`^(${qualifierPattern})(?:-level)?\\s+(.+)$`, "i"),
      );

      if (existingQualifier) {
        return `${capitalize(existingQualifier[1])} ${existingQualifier[2].trim()}`;
      }

      const bioMatch = userBio.match(
        new RegExp(
          `\\b(${qualifierPattern})(?:-level)?\\s+${skillPhrasePattern(
            trimmedSkill,
          )}\\b`,
          "i",
        ),
      );

      return bioMatch
        ? `${capitalize(bioMatch[1])} ${trimmedSkill}`
        : trimmedSkill;
    }),
  );
}

export function findExactCoveredSkills(
  extractedSkills: string[],
  requiredSkills: string[],
): CoveredSkill[] {
  const extractedByKey = new Map(
    extractedSkills.map((skill) => [comparableSkillKey(skill), skill]),
  );

  return requiredSkills.flatMap((requiredSkill) => {
    const evidenceSkill = extractedByKey.get(comparableSkillKey(requiredSkill));

    return evidenceSkill ? [{ requiredSkill, evidenceSkill }] : [];
  });
}

function isLowerProficiencyEvidence(
  evidenceSkill: string,
  requiredSkill: string,
) {
  const evidenceKey = canonicalKey(evidenceSkill);
  const requiredKey = canonicalKey(requiredSkill);

  return LOWER_PROFICIENCY_QUALIFIERS.some(
    (qualifier) =>
      evidenceKey === `${qualifier} ${requiredKey}` ||
      evidenceKey === `${qualifier}-level ${requiredKey}`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function exactInputValue(
  value: unknown,
  allowedValues: Map<string, string>,
  fieldName: string,
) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${fieldName} must be a non-empty string.`);
  }

  const exactValue = allowedValues.get(canonicalKey(value));

  if (!exactValue) {
    throw new Error(`${fieldName} was not grounded in the supplied inputs.`);
  }

  return exactValue;
}

function nonEmptyString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${fieldName} must be a non-empty string.`);
  }

  return value.trim();
}

function isGenericMilestoneTitle(title: string, gapSkill: string) {
  const normalizedTitle = canonicalKey(title);
  const normalizedGap = canonicalKey(gapSkill);

  return (
    normalizedTitle === normalizedGap ||
    ["build", "learn", "study", "practice"].some(
      (verb) => normalizedTitle === `${verb} ${normalizedGap}`,
    )
  );
}

export function validateRoadmapResponse(
  value: unknown,
  extractedSkills: string[],
  requiredSkills: string[],
): ValidatedRoadmap {
  if (!isRecord(value)) {
    throw new Error("Roadmap response must be a JSON object.");
  }

  if (!Array.isArray(value.coveredSkills) || !Array.isArray(value.gapPaths)) {
    throw new Error("Roadmap response is missing coveredSkills or gapPaths.");
  }

  const requiredByKey = new Map(
    requiredSkills.map((skill) => [canonicalKey(skill), skill]),
  );
  const extractedByKey = new Map(
    extractedSkills.map((skill) => [canonicalKey(skill), skill]),
  );
  const classifiedRequiredSkills = new Set<string>();
  const coveredSkills: CoveredSkill[] = value.coveredSkills.map(
    (candidate, index) => {
      if (!isRecord(candidate)) {
        throw new Error(`coveredSkills[${index}] must be an object.`);
      }

      const requiredSkill = exactInputValue(
        candidate.requiredSkill,
        requiredByKey,
        `coveredSkills[${index}].requiredSkill`,
      );
      const evidenceSkill = exactInputValue(
        candidate.evidenceSkill,
        extractedByKey,
        `coveredSkills[${index}].evidenceSkill`,
      );
      const requiredKey = canonicalKey(requiredSkill);

      if (isLowerProficiencyEvidence(evidenceSkill, requiredSkill)) {
        throw new Error(
          `${evidenceSkill} cannot fully cover the ${requiredSkill} requirement.`,
        );
      }

      if (classifiedRequiredSkills.has(requiredKey)) {
        throw new Error(`${requiredSkill} was classified more than once.`);
      }

      classifiedRequiredSkills.add(requiredKey);

      return {
        requiredSkill,
        evidenceSkill,
      };
    },
  );
  const gapPaths: GapPath[] = value.gapPaths.map((candidate, index) => {
    if (!isRecord(candidate) || !isRecord(candidate.milestone)) {
      throw new Error(`gapPaths[${index}] must contain a milestone object.`);
    }

    const gapSkill = exactInputValue(
      candidate.gapSkill,
      requiredByKey,
      `gapPaths[${index}].gapSkill`,
    );
    const gapKey = canonicalKey(gapSkill);

    if (classifiedRequiredSkills.has(gapKey)) {
      throw new Error(`${gapSkill} was classified more than once.`);
    }

    classifiedRequiredSkills.add(gapKey);

    let transferableSkill: string | null = null;
    let reasoning: string | null = null;

    if (candidate.transferableSkill !== null) {
      transferableSkill = exactInputValue(
        candidate.transferableSkill,
        extractedByKey,
        `gapPaths[${index}].transferableSkill`,
      );

      if (canonicalKey(transferableSkill) === gapKey) {
        throw new Error(
          `${gapSkill} cannot be both a transferable skill and a missing gap.`,
        );
      }

      reasoning = nonEmptyString(
        candidate.reasoning,
        `gapPaths[${index}].reasoning`,
      );
    } else if (candidate.reasoning !== null) {
      throw new Error(
        `gapPaths[${index}].reasoning must be null when no transferable skill exists.`,
      );
    }

    const milestone = {
      title: nonEmptyString(
        candidate.milestone.title,
        `gapPaths[${index}].milestone.title`,
      ),
      description: nonEmptyString(
        candidate.milestone.description,
        `gapPaths[${index}].milestone.description`,
      ),
    };

    if (isGenericMilestoneTitle(milestone.title, gapSkill)) {
      throw new Error(
        `The milestone for ${gapSkill} must name a concrete deliverable.`,
      );
    }

    return {
      gapSkill,
      transferableSkill,
      reasoning,
      milestone,
    };
  });

  const missingClassifications = requiredSkills.filter(
    (skill) => !classifiedRequiredSkills.has(canonicalKey(skill)),
  );

  if (missingClassifications.length > 0) {
    throw new Error(
      `Roadmap omitted required skills: ${missingClassifications.join(", ")}.`,
    );
  }

  return {
    coveredSkills,
    gapPaths,
  };
}
