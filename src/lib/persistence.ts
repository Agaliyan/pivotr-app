import type { CoveredSkill, RoadmapAnalysis } from "./adapter";
import type {
  MatchFitTier,
  RoleEvidenceMapping,
} from "./matching";
import {
  getTransitionCompetencyDefinition,
  type TransitionFoundation,
} from "./transition-taxonomy";

export const ANALYSIS_PIPELINE_VERSION = "match-v6-career-translation";
export const ROADMAP_PROMPT_VERSION = "roadmap-v2";

export type PersistedMatchedRole = {
  job_id?: string;
  job_title: string;
  industry_sector?: string;
  required_skills: string[];
  raw_description?: string;
  profile_key?: string;
  role_family?: string;
  specialization?: string;
  seniority?: string;
  supporting_skills?: string[];
  source_count?: number;
  dataset_version?: string;
  fitTier: MatchFitTier | "legacy";
  fitExplanation: string;
  matchPercentage?: number;
  coveredRequirementCount: number;
  coveredRequirements: CoveredSkill[];
  transferableRequirementCount: number;
  transitionFoundationCount: number;
  transitionFoundations: TransitionFoundation[];
  totalRequirementCount: number;
  evidenceMappings: RoleEvidenceMapping[];
};

export type CareerAnalysisRow = {
  id: string;
  user_id: string;
  user_bio: string;
  extracted_skills: unknown;
  matched_roles: unknown;
  created_at: string;
};

export type CareerMapRow = {
  id: string;
  analysis_id: string;
  selected_role: unknown;
  analysis_snapshot: unknown;
  nodes: unknown;
  edges: unknown;
  prompt_version: string;
  created_at: string;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function finiteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizeEvidenceMappings(
  value: unknown,
  requiredSkills: string[],
): RoleEvidenceMapping[] {
  if (!Array.isArray(value)) return [];

  const requiredByKey = new Map(
    requiredSkills.map((skill) => [skill.toLowerCase().trim(), skill]),
  );
  const seenRequirements = new Set<string>();
  const mappings: RoleEvidenceMapping[] = [];

  for (const candidate of value) {
    if (!isRecord(candidate)) continue;

    const userSkill = optionalString(candidate.userSkill);
    const sourceEvidence = optionalString(candidate.sourceEvidence);
    const suppliedRequirement = optionalString(candidate.requiredSkill);
    const reasoning = optionalString(candidate.reasoning);
    const requiredSkill = suppliedRequirement
      ? requiredByKey.get(suppliedRequirement.toLowerCase())
      : undefined;
    const requiredKey = requiredSkill?.toLowerCase();

    if (
      !userSkill ||
      !sourceEvidence ||
      !requiredSkill ||
      !requiredKey ||
      !reasoning ||
      seenRequirements.has(requiredKey) ||
      userSkill.length > 120 ||
      sourceEvidence.length > 240 ||
      reasoning.length > 320
    ) {
      continue;
    }

    seenRequirements.add(requiredKey);
    mappings.push({ userSkill, sourceEvidence, requiredSkill, reasoning });
  }

  return mappings;
}

function sanitizeCoveredRequirements(
  value: unknown,
  requiredSkills: string[],
): CoveredSkill[] {
  if (!Array.isArray(value)) return [];

  const requiredByKey = new Map(
    requiredSkills.map((skill) => [skill.toLowerCase().trim(), skill]),
  );
  const seen = new Set<string>();

  return value.flatMap((candidate) => {
    if (!isRecord(candidate)) return [];

    const suppliedRequirement = optionalString(candidate.requiredSkill);
    const evidenceSkill = optionalString(candidate.evidenceSkill);
    const requiredSkill = suppliedRequirement
      ? requiredByKey.get(suppliedRequirement.toLowerCase())
      : undefined;
    const requiredKey = requiredSkill?.toLowerCase();

    if (!requiredSkill || !requiredKey || !evidenceSkill || seen.has(requiredKey)) {
      return [];
    }

    seen.add(requiredKey);
    return [{ requiredSkill, evidenceSkill }];
  });
}

function sanitizeTransitionFoundations(
  value: unknown,
  requiredSkills: string[],
): TransitionFoundation[] {
  if (!Array.isArray(value)) return [];

  const requiredByKey = new Map(
    requiredSkills.map((skill) => [skill.toLowerCase().trim(), skill]),
  );
  const seenCompetencies = new Set<string>();
  const foundations: TransitionFoundation[] = [];

  for (const candidate of value) {
    if (!isRecord(candidate)) continue;

    const competencyId = optionalString(candidate.competencyId)?.toLowerCase();
    const definition = competencyId
      ? getTransitionCompetencyDefinition(competencyId)
      : undefined;
    const competency = optionalString(candidate.competency);
    const sourceEvidence = optionalString(candidate.sourceEvidence);
    const reasoning = optionalString(candidate.reasoning);
    const strength = finiteNumber(candidate.strength, 0);
    const supportedRequirements = sanitizeStringArray(
      candidate.supportedRequirements,
      requiredSkills.length,
    ).flatMap((requirement) => {
      const exactRequirement = requiredByKey.get(requirement.toLowerCase());
      return exactRequirement ? [exactRequirement] : [];
    });

    if (
      !competencyId ||
      !definition ||
      competency !== definition.label ||
      !sourceEvidence ||
      !reasoning ||
      strength <= 0 ||
      strength > 1 ||
      seenCompetencies.has(competencyId)
    ) {
      continue;
    }

    seenCompetencies.add(competencyId);
    foundations.push({
      competencyId,
      competency,
      sourceEvidence,
      reasoning,
      strength,
      supportedRequirements,
    });
  }

  return foundations;
}

export function sanitizeStringArray(value: unknown, maximum = 20) {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const strings: string[] = [];

  for (const candidate of value) {
    if (typeof candidate !== "string") continue;
    const item = candidate.trim();
    const key = item.toLowerCase();

    if (!item || item.length > 120 || seen.has(key)) continue;
    seen.add(key);
    strings.push(item);
    if (strings.length >= maximum) break;
  }

  return strings;
}

export function sanitizeMatchedRole(value: unknown): PersistedMatchedRole | null {
  if (!isRecord(value)) return null;

  const jobTitle = optionalString(value.job_title);
  const requiredSkills = sanitizeStringArray(value.required_skills, 20);

  if (!jobTitle || jobTitle.length > 160 || requiredSkills.length === 0) {
    return null;
  }

  const legacyPercentage =
    typeof value.matchPercentage === "number" &&
    Number.isFinite(value.matchPercentage)
      ? Math.max(0, Math.min(100, Math.round(value.matchPercentage)))
      : undefined;
  const coveredRequirementCount = Math.max(
    0,
    Math.min(
      requiredSkills.length,
      Math.round(finiteNumber(value.coveredRequirementCount, 0)),
    ),
  );
  const coveredRequirements = sanitizeCoveredRequirements(
    value.coveredRequirements,
    requiredSkills,
  );
  const evidenceMappings = sanitizeEvidenceMappings(
    value.evidenceMappings,
    requiredSkills,
  );
  const transitionFoundations = sanitizeTransitionFoundations(
    value.transitionFoundations,
    requiredSkills,
  );
  const transferableRequirementCount = Math.max(
    0,
    Math.min(
      requiredSkills.length - coveredRequirementCount,
      Math.round(
        finiteNumber(
          value.transferableRequirementCount,
          evidenceMappings.length,
        ),
      ),
    ),
  );
  const suppliedFitTier = optionalString(value.fitTier);
  const fitTier: PersistedMatchedRole["fitTier"] =
    suppliedFitTier === "strong" || suppliedFitTier === "exploratory"
      ? suppliedFitTier
      : "legacy";
  const suppliedExplanation = optionalString(value.fitExplanation);
  const evidenceCount =
    coveredRequirementCount + transferableRequirementCount;
  const fitExplanation = suppliedExplanation?.slice(0, 320) ??
    (fitTier === "legacy"
      ? "This saved result was created before evidence-calibrated matching."
      : `${evidenceCount} of ${requiredSkills.length} requirements have grounded evidence.`);

  const jobId = optionalString(value.job_id);
  const industrySector = optionalString(value.industry_sector);
  const rawDescription = optionalString(value.raw_description);
  const profileKey = optionalString(value.profile_key);
  const roleFamily = optionalString(value.role_family);
  const specialization = optionalString(value.specialization);
  const seniority = optionalString(value.seniority);
  const supportingSkills = sanitizeStringArray(value.supporting_skills, 20);
  const datasetVersion = optionalString(value.dataset_version);
  const sourceCount = Math.max(0, Math.round(finiteNumber(value.source_count, 0)));

  return {
    ...(jobId ? { job_id: jobId } : {}),
    job_title: jobTitle,
    ...(industrySector ? { industry_sector: industrySector } : {}),
    required_skills: requiredSkills,
    ...(rawDescription ? { raw_description: rawDescription } : {}),
    ...(profileKey ? { profile_key: profileKey } : {}),
    ...(roleFamily ? { role_family: roleFamily } : {}),
    ...(specialization ? { specialization } : {}),
    ...(seniority ? { seniority } : {}),
    ...(supportingSkills.length ? { supporting_skills: supportingSkills } : {}),
    ...(sourceCount > 0 ? { source_count: sourceCount } : {}),
    ...(datasetVersion ? { dataset_version: datasetVersion } : {}),
    fitTier,
    fitExplanation,
    ...(legacyPercentage !== undefined
      ? { matchPercentage: legacyPercentage }
      : {}),
    coveredRequirementCount,
    coveredRequirements,
    transferableRequirementCount,
    transitionFoundationCount: transitionFoundations.length,
    transitionFoundations,
    totalRequirementCount: requiredSkills.length,
    evidenceMappings,
  };
}

export function sanitizeMatchedRoles(value: unknown) {
  if (!Array.isArray(value)) return [];

  const roles = [] as PersistedMatchedRole[];

  for (const candidate of value) {
    const role = sanitizeMatchedRole(candidate);

    if (role) roles.push(role);
    if (roles.length === 3) break;
  }

  return roles;
}

export function isRoadmapAnalysis(value: unknown): value is RoadmapAnalysis {
  return (
    isRecord(value) &&
    Array.isArray(value.transferableSkills) &&
    Array.isArray(value.coveredSkills) &&
    Array.isArray(value.gapPaths)
  );
}

export function roleIdentity(role: PersistedMatchedRole) {
  return role.job_id ?? role.job_title.toLowerCase().trim();
}

export function roleFitLabel(role: PersistedMatchedRole) {
  if (role.fitTier === "strong") return "Strong Pivot Potential";
  if (role.fitTier === "exploratory") return "Exploratory Pivot";
  return "Legacy Result";
}
