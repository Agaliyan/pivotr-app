import catalog from "../../data/learning/learning_resources.json";

export const LEARNING_RESOURCE_LIMITS = {
  maximumGapSkills: 10,
  maximumResourcesPerSkill: 3,
  maximumSkillLength: 120,
} as const;

export type LearningResourceType =
  | "course"
  | "documentation"
  | "tutorial"
  | "project";

export type LearningResourceLevel =
  | "beginner"
  | "intermediate"
  | "advanced"
  | "all";

export type LearningCostType = "free" | "freemium" | "paid";
export type LearningSourceQuality = "official" | "established" | "community";

export type LearningResourceRow = {
  id?: string;
  skill_key: string;
  title: string;
  provider: string;
  url: string;
  resource_type: string;
  level: string;
  is_active?: boolean;
};

export type LearningResource = {
  id?: string;
  title: string;
  provider: string;
  url: string;
  resourceType: LearningResourceType;
  level: LearningResourceLevel;
  costType: LearningCostType;
  sourceQuality: LearningSourceQuality;
  priority: number;
  description: string;
};

export type LearningGuide = {
  gapSkill: string;
  resources: LearningResource[];
};

type CatalogResource = (typeof catalog.resources)[number];

const resourceTypes = new Set<LearningResourceType>([
  "course",
  "documentation",
  "tutorial",
  "project",
]);
const resourceLevels = new Set<LearningResourceLevel>([
  "beginner",
  "intermediate",
  "advanced",
  "all",
]);
const catalogSkillsByKey = new Map<string, string>();
const metadataBySkillAndUrl = new Map<string, CatalogResource>();

function canonicalKey(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

for (const resource of catalog.resources) {
  for (const skill of resource.skillKeys) {
    const skillKey = canonicalKey(skill);
    catalogSkillsByKey.set(skillKey, skill);
    metadataBySkillAndUrl.set(`${skillKey}\n${resource.url}`, resource);
  }
}

export const LEARNING_CATALOG_VERSION = catalog.catalogVersion;

export function sanitizeGapSkills(value: unknown) {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const skills: string[] = [];

  for (const candidate of value) {
    if (typeof candidate !== "string") continue;

    const supplied = candidate.trim();
    const key = canonicalKey(supplied);
    const catalogLabel = catalogSkillsByKey.get(key);

    if (
      !supplied ||
      supplied.length > LEARNING_RESOURCE_LIMITS.maximumSkillLength ||
      !catalogLabel ||
      seen.has(key)
    ) {
      continue;
    }

    seen.add(key);
    skills.push(catalogLabel);

    if (skills.length === LEARNING_RESOURCE_LIMITS.maximumGapSkills) break;
  }

  return skills;
}

export function expandLearningCatalog() {
  return catalog.resources.flatMap((resource) =>
    resource.skillKeys.map((skillKey) => ({
      skill_key: skillKey,
      title: resource.title,
      provider: resource.provider,
      url: resource.url,
      resource_type: resource.resourceType,
      level: resource.level,
      is_active: true,
    })),
  );
}

function resourceCategory(type: LearningResourceType) {
  if (type === "documentation") return "reference";
  if (type === "project") return "practice";
  return "learn";
}

function resourceScore(resource: LearningResource) {
  const sourceScore =
    resource.sourceQuality === "official"
      ? 40
      : resource.sourceQuality === "established"
        ? 25
        : 10;
  const costScore =
    resource.costType === "free"
      ? 12
      : resource.costType === "freemium"
        ? 6
        : 0;
  const levelScore =
    resource.level === "beginner" ? 8 : resource.level === "all" ? 6 : 3;
  const typeScore =
    resource.resourceType === "course"
      ? 4
      : resource.resourceType === "tutorial"
        ? 3
        : 2;

  return resource.priority + sourceScore + costScore + levelScore + typeScore;
}

function toLearningResource(row: LearningResourceRow, skill: string) {
  const metadata = metadataBySkillAndUrl.get(
    `${canonicalKey(skill)}\n${row.url}`,
  );

  if (!metadata) return null;

  if (
    !resourceTypes.has(row.resource_type as LearningResourceType) ||
    !resourceLevels.has(row.level as LearningResourceLevel)
  ) {
    return null;
  }

  return {
    ...(row.id ? { id: row.id } : {}),
    title: row.title,
    provider: row.provider,
    url: row.url,
    resourceType: row.resource_type as LearningResourceType,
    level: row.level as LearningResourceLevel,
    costType: metadata.costType as LearningCostType,
    sourceQuality: metadata.sourceQuality as LearningSourceQuality,
    priority: ("priority" in metadata ? metadata.priority : 0) ?? 0,
    description: metadata.description,
  } satisfies LearningResource;
}

export function rankLearningResources(
  requestedSkills: string[],
  rows: LearningResourceRow[],
): LearningGuide[] {
  const gapSkills = sanitizeGapSkills(requestedSkills);

  return gapSkills.map((gapSkill) => {
    const candidates = rows
      .filter(
        (row) =>
          row.is_active !== false &&
          canonicalKey(row.skill_key) === canonicalKey(gapSkill),
      )
      .flatMap((row) => {
        const resource = toLearningResource(row, gapSkill);
        return resource ? [resource] : [];
      })
      .sort((left, right) => {
        const scoreDifference = resourceScore(right) - resourceScore(left);
        return scoreDifference || left.title.localeCompare(right.title);
      });
    const selected: LearningResource[] = [];
    const selectedUrls = new Set<string>();

    for (const category of ["learn", "reference", "practice"]) {
      const candidate = candidates.find(
        (resource) =>
          resourceCategory(resource.resourceType) === category &&
          !selectedUrls.has(resource.url),
      );

      if (!candidate) continue;
      selected.push(candidate);
      selectedUrls.add(candidate.url);
    }

    for (const candidate of candidates) {
      if (
        selected.length >= LEARNING_RESOURCE_LIMITS.maximumResourcesPerSkill ||
        selectedUrls.has(candidate.url)
      ) {
        continue;
      }

      selected.push(candidate);
      selectedUrls.add(candidate.url);
    }

    return {
      gapSkill,
      resources: selected.slice(
        0,
        LEARNING_RESOURCE_LIMITS.maximumResourcesPerSkill,
      ),
    };
  });
}
