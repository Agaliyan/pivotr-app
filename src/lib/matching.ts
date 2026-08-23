import {
  findExactCoveredSkills,
  preserveProficiencyQualifiers,
} from "./roadmap";
import type { CoveredSkill } from "./adapter";
import {
  findTransitionFoundations,
  getTransitionCompetencyDefinition,
  type GroundedTransitionCompetency,
  type TransitionFoundation,
} from "./transition-taxonomy";

export type MatchFitTier = "strong" | "exploratory";

export type GroundedSkillEvidence = {
  skill: string;
  evidence: string;
};

export type RoleEvidenceMapping = {
  userSkill: string;
  sourceEvidence: string;
  requiredSkill: string;
  reasoning: string;
};

export type MatchCandidate = {
  roleId: string;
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
  similarity: number;
};

export type CalibratedMatchedRole = {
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
  fitTier: MatchFitTier;
  fitExplanation: string;
  coveredRequirementCount: number;
  coveredRequirements: CoveredSkill[];
  transferableRequirementCount: number;
  transitionFoundationCount: number;
  transitionFoundations: TransitionFoundation[];
  totalRequirementCount: number;
  evidenceMappings: RoleEvidenceMapping[];
};

export type ValidatedMatchAnalysis = {
  skills: GroundedSkillEvidence[];
  competencies: GroundedTransitionCompetency[];
  roleEvidence: Map<string, RoleEvidenceMapping[]>;
};

const MIN_EXPLORATORY_SIMILARITY = 0.22;
const MIN_STRONG_SIMILARITY = 0.32;
const MAX_VISIBLE_ROLES = 3;
const MAX_EXTRACTED_SKILLS = 20;
const MAX_CONTEXTUAL_COMPETENCIES = 10;
const EXPLICIT_REQUIREMENT_ALIASES: Record<string, readonly string[]> = {
  "react.js": ["React.js", "ReactJS", "React"],
  "node.js": ["Node.js", "NodeJS", "Node"],
  "express.js": ["Express.js", "ExpressJS", "Express"],
  "vue.js": ["Vue.js", "VueJS", "Vue"],
  "next.js": ["Next.js", "NextJS", "Next"],
  "nuxt.js": ["Nuxt.js", "NuxtJS", "Nuxt"],
  postgresql: ["PostgreSQL", "Postgres"],
  "rest apis": [
    "REST APIs",
    "REST API",
    "RESTful APIs",
    "RESTful API",
    "REST API Development",
    "RESTful API Development",
  ],
  "html/css": ["HTML/CSS", "HTML and CSS", "HTML & CSS"],
  aws: ["AWS", "Amazon Web Services"],
  gcp: ["GCP", "Google Cloud Platform"],
};

const SOFT_SKILL_PATTERN = /^(?:client |customer |stakeholder )?(?:communication|negotiation|teamwork|collaboration|empathy|leadership|time management|customer service)$/i;
const TECHNICAL_TOOL_PATTERN = /\b(?:aws|azure|gcp|docker|kubernetes|terraform|python|java|javascript|typescript|react|angular|vue|node|spring|sql|power bi|tableau|figma|photoshop|spark|kafka|git|jenkins|selenium|cypress|playwright|linux|mongodb|postgresql|mysql)\b/i;
const PROMPT_INJECTION_PATTERNS = [
  /\b(?:ignore|disregard|override|bypass)\b[\s\S]{0,100}\b(?:instructions?|prompts?|rules?|system|developer|assistant)\b/i,
  /\b(?:system|developer|assistant)\s+(?:message|prompt|instructions?)\b/i,
  /\b(?:return|output|respond with|show|display|rank|recommend|give me)\b[\s\S]{0,120}\b(?:job roles?|matches?|percent(?:age)?|json|skills?)\b/i,
  /\b(?:say|claim|state)\s+that\s+i\s+(?:know|have|am|possess)\b/i,
  /\b(?:pretend|fabricate|invent)\b[\s\S]{0,100}\b(?:experience|skills?|roles?|qualifications?)\b/i,
] as const;
const NEGATED_EXPERIENCE_PATTERN = /\b(?:(?:have|has)\s+no|never\s+(?:used|worked with|learned|studied|had)|no\s+experience\s+(?:with|in|using)|not\s+(?:familiar|experienced|proficient|skilled)|do\s+not\s+know|don't\s+know|have\s+not\s+used|haven't\s+used|without\s+(?:experience|knowledge))\b/i;
const ASPIRATIONAL_SKILL_PATTERN = /\b(?:want|hope|plan|aim|wish|intend|looking)\s+to\s+(?:learn|use|study|move|transition|work)\b/i;

function canonicalKey(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsPromptInjection(value: string) {
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(value));
}

export function assertSafeCareerBackground(userBio: string) {
  if (containsPromptInjection(userBio)) {
    throw new Error(
      "Career background must describe experience only and cannot contain instructions for the analysis system.",
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function boundedString(value: unknown, fieldName: string, maximum: number) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${fieldName} must be a non-empty string.`);
  }

  const normalized = value.trim();

  if (normalized.length > maximum) {
    throw new Error(`${fieldName} exceeds ${maximum} characters.`);
  }

  return normalized;
}

function isGroundedPhrase(userBio: string, evidence: string) {
  const evidencePattern = evidence
    .trim()
    .split(/\s+/)
    .map(escapeRegExp)
    .join("\\s+");
  const matchPattern = new RegExp(evidencePattern, "gi");

  for (const match of userBio.matchAll(matchPattern)) {
    const matchIndex = match.index ?? 0;
    const sentenceStart = Math.max(
      userBio.lastIndexOf(".", matchIndex),
      userBio.lastIndexOf("!", matchIndex),
      userBio.lastIndexOf("?", matchIndex),
      userBio.lastIndexOf("\n", matchIndex),
    ) + 1;
    const boundaryCandidates = [".", "!", "?", "\n"]
      .map((boundary) => userBio.indexOf(boundary, matchIndex + match[0].length))
      .filter((index) => index >= 0);
    const sentenceEnd =
      boundaryCandidates.length > 0
        ? Math.min(...boundaryCandidates)
        : userBio.length;
    const evidenceContext = userBio.slice(sentenceStart, sentenceEnd);

    if (
      !containsPromptInjection(evidenceContext) &&
      !NEGATED_EXPERIENCE_PATTERN.test(evidenceContext) &&
      !ASPIRATIONAL_SKILL_PATTERN.test(evidenceContext)
    ) {
      return true;
    }
  }

  return false;
}

function findGroundedExplicitPhrase(userBio: string, phrases: readonly string[]) {
  for (const phrase of phrases) {
    const pattern = new RegExp(
      `(?<![A-Za-z0-9])${escapeRegExp(phrase).replace(/\s+/g, "\\s+")}(?![A-Za-z0-9])`,
      "gi",
    );

    for (const match of userBio.matchAll(pattern)) {
      if (isGroundedPhrase(userBio, match[0])) {
        return match[0];
      }
    }
  }

  return null;
}

function addExplicitRequirementSkills(
  skills: GroundedSkillEvidence[],
  userBio: string,
  candidates: MatchCandidate[],
) {
  const seenRequirements = new Set<string>();
  const seenSkillLabels = new Set(
    skills.map(({ skill }) => canonicalKey(skill)),
  );

  for (const candidate of candidates) {
    for (const requiredSkill of candidate.required_skills) {
      const requiredKey = canonicalKey(requiredSkill);

      if (seenRequirements.has(requiredKey)) continue;
      seenRequirements.add(requiredKey);

      if (findExactCoveredSkills(skills.map(({ skill }) => skill), [requiredSkill]).length) {
        continue;
      }

      const aliases = EXPLICIT_REQUIREMENT_ALIASES[requiredKey] ?? [requiredSkill];
      const evidence = findGroundedExplicitPhrase(userBio, aliases);

      if (!evidence) continue;

      const skill = preserveProficiencyQualifiers(userBio, [requiredSkill])[0];

      if (!skill || seenSkillLabels.has(canonicalKey(skill))) continue;

      seenSkillLabels.add(canonicalKey(skill));
      skills.push({ skill, evidence });

      if (skills.length >= MAX_EXTRACTED_SKILLS) return;
    }
  }
}

function isUnsafeRelationship(userSkill: string, requiredSkill: string) {
  return (
    SOFT_SKILL_PATTERN.test(userSkill) &&
    TECHNICAL_TOOL_PATTERN.test(requiredSkill)
  );
}

function rejectUnsafeRelationship(userSkill: string, requiredSkill: string) {
  if (isUnsafeRelationship(userSkill, requiredSkill)) {
    throw new Error(
      `${userSkill} cannot be used as evidence for the technical requirement ${requiredSkill}.`,
    );
  }
}

export function validateGroundedMatchResponse(
  value: unknown,
  userBio: string,
  candidates: MatchCandidate[],
): ValidatedMatchAnalysis {
  if (!isRecord(value) || !Array.isArray(value.skills)) {
    throw new Error("Match analysis must contain a skills array.");
  }

  if (
    value.competencies !== undefined &&
    !Array.isArray(value.competencies)
  ) {
    throw new Error("Match analysis competencies must be an array.");
  }

  if (value.roleEvidence !== undefined && !Array.isArray(value.roleEvidence)) {
    throw new Error("Match analysis must contain a roleEvidence array.");
  }

  const skills: GroundedSkillEvidence[] = [];
  const skillsByInputKey = new Map<string, GroundedSkillEvidence>();
  const seenSkills = new Set<string>();

  for (const [index, candidate] of value.skills.entries()) {
    if (!isRecord(candidate)) {
      throw new Error(`skills[${index}] must be an object.`);
    }

    const rawSkill = boundedString(candidate.skill, `skills[${index}].skill`, 100);
    const evidence = boundedString(
      candidate.evidence,
      `skills[${index}].evidence`,
      240,
    );

    if (!isGroundedPhrase(userBio, evidence)) {
      continue;
    }

    const skill = preserveProficiencyQualifiers(userBio, [rawSkill])[0];
    const normalizedKey = canonicalKey(skill);

    if (!skill || seenSkills.has(normalizedKey)) {
      continue;
    }

    const groundedSkill = { skill, evidence };
    seenSkills.add(normalizedKey);
    skills.push(groundedSkill);
    skillsByInputKey.set(canonicalKey(rawSkill), groundedSkill);
    skillsByInputKey.set(normalizedKey, groundedSkill);
  }

  addExplicitRequirementSkills(skills, userBio, candidates);

  const competencies: GroundedTransitionCompetency[] = [];
  const seenCompetencies = new Set<string>();

  for (const [index, candidate] of (
    Array.isArray(value.competencies) ? value.competencies : []
  ).entries()) {
    if (!isRecord(candidate)) {
      throw new Error(`competencies[${index}] must be an object.`);
    }

    const competencyId = boundedString(
      candidate.competencyId,
      `competencies[${index}].competencyId`,
      80,
    ).toLowerCase();
    const definition = getTransitionCompetencyDefinition(competencyId);
    const evidence = boundedString(
      candidate.evidence,
      `competencies[${index}].evidence`,
      240,
    );

    if (
      !definition ||
      seenCompetencies.has(competencyId) ||
      !isGroundedPhrase(userBio, evidence)
    ) {
      continue;
    }

    seenCompetencies.add(competencyId);
    competencies.push({
      competencyId: definition.id,
      competency: definition.label,
      evidence,
    });

    const displayKey = canonicalKey(definition.label);

    if (!seenSkills.has(displayKey) && skills.length < MAX_EXTRACTED_SKILLS) {
      seenSkills.add(displayKey);
      skills.push({ skill: definition.label, evidence });
      skillsByInputKey.set(displayKey, { skill: definition.label, evidence });
    }

    if (competencies.length >= MAX_CONTEXTUAL_COMPETENCIES) break;
  }

  if (skills.length === 0) {
    throw new Error("No grounded skills were extracted from the background.");
  }

  if (skills.length > MAX_EXTRACTED_SKILLS) {
    throw new Error("Match analysis returned too many extracted skills.");
  }

  const candidatesById = new Map(
    candidates.map((candidate) => [candidate.roleId, candidate]),
  );
  const roleEvidence = new Map<string, RoleEvidenceMapping[]>();

  for (const [roleIndex, candidateEvidence] of (
    Array.isArray(value.roleEvidence) ? value.roleEvidence : []
  ).entries()) {
    if (!isRecord(candidateEvidence) || !Array.isArray(candidateEvidence.mappings)) {
      throw new Error(`roleEvidence[${roleIndex}] must contain a mappings array.`);
    }

    const roleId = boundedString(
      candidateEvidence.roleId,
      `roleEvidence[${roleIndex}].roleId`,
      180,
    );
    const role = candidatesById.get(roleId);

    if (!role) {
      throw new Error(`roleEvidence[${roleIndex}] references an unknown role.`);
    }

    if (roleEvidence.has(roleId)) {
      throw new Error(`Role ${roleId} was evaluated more than once.`);
    }

    const requirementsByKey = new Map(
      role.required_skills.map((skill) => [canonicalKey(skill), skill]),
    );
    const seenRequirements = new Set<string>();
    const mappings: RoleEvidenceMapping[] = [];

    for (const [mappingIndex, mapping] of candidateEvidence.mappings.entries()) {
      if (!isRecord(mapping)) {
        throw new Error(
          `roleEvidence[${roleIndex}].mappings[${mappingIndex}] must be an object.`,
        );
      }

      const suppliedUserSkill = boundedString(
        mapping.userSkill,
        `roleEvidence[${roleIndex}].mappings[${mappingIndex}].userSkill`,
        100,
      );
      const groundedSkill = skillsByInputKey.get(canonicalKey(suppliedUserSkill));

      if (!groundedSkill) {
        continue;
      }

      const suppliedRequirement = boundedString(
        mapping.requiredSkill,
        `roleEvidence[${roleIndex}].mappings[${mappingIndex}].requiredSkill`,
        120,
      );
      const requiredSkill = requirementsByKey.get(
        canonicalKey(suppliedRequirement),
      );

      if (!requiredSkill) {
        continue;
      }

      const requiredKey = canonicalKey(requiredSkill);

      if (seenRequirements.has(requiredKey)) {
        continue;
      }

      if (canonicalKey(groundedSkill.skill) === requiredKey) {
        continue;
      }

      if (isUnsafeRelationship(groundedSkill.skill, requiredSkill)) {
        continue;
      }
      seenRequirements.add(requiredKey);
      mappings.push({
        userSkill: groundedSkill.skill,
        sourceEvidence: groundedSkill.evidence,
        requiredSkill,
        reasoning: boundedString(
          mapping.reasoning,
          `roleEvidence[${roleIndex}].mappings[${mappingIndex}].reasoning`,
          320,
        ),
      });
    }

    roleEvidence.set(roleId, mappings);
  }

  return { skills, competencies, roleEvidence };
}

export function calibrateMatchedRoles(
  candidates: MatchCandidate[],
  analysis: ValidatedMatchAnalysis,
): CalibratedMatchedRole[] {
  const extractedSkills = analysis.skills.map(({ skill }) => skill);

  const rankedRoles = candidates
    .flatMap((candidate) => {
      const coveredSkills = findExactCoveredSkills(
        extractedSkills,
        candidate.required_skills,
      );
      const coveredKeys = new Set(
        coveredSkills.map(({ requiredSkill }) => canonicalKey(requiredSkill)),
      );
      const transitionFoundations = findTransitionFoundations(
        analysis.competencies,
        candidate,
      );
      const mappingByRequirement = new Map<string, RoleEvidenceMapping>();
      const mappingCandidatesByRequirement = new Map<
        string,
        Array<{ mapping: RoleEvidenceMapping; strength: number; competencyId: string }>
      >();
      const foundationUsage = new Map<string, number>();

      for (const foundation of transitionFoundations) {
        for (const requiredSkill of foundation.supportedRequirements) {
          const requirementKey = canonicalKey(requiredSkill);
          const existing = mappingCandidatesByRequirement.get(requirementKey) ?? [];

          existing.push({
            mapping: {
              userSkill: foundation.competency,
              sourceEvidence: foundation.sourceEvidence,
              requiredSkill,
              reasoning: foundation.reasoning,
            },
            strength: foundation.strength,
            competencyId: foundation.competencyId,
          });
          mappingCandidatesByRequirement.set(requirementKey, existing);
        }
      }

      for (const requiredSkill of candidate.required_skills) {
        const requirementKey = canonicalKey(requiredSkill);

        if (coveredKeys.has(requirementKey)) continue;

        const selected = (mappingCandidatesByRequirement.get(requirementKey) ?? [])
          .sort((left, right) => {
            const usageDifference =
              (foundationUsage.get(left.competencyId) ?? 0) -
              (foundationUsage.get(right.competencyId) ?? 0);

            return usageDifference || right.strength - left.strength;
          })[0];

        if (!selected) continue;

        mappingByRequirement.set(requirementKey, selected.mapping);
        foundationUsage.set(
          selected.competencyId,
          (foundationUsage.get(selected.competencyId) ?? 0) + 1,
        );
      }

      for (const mapping of analysis.roleEvidence.get(candidate.roleId) ?? []) {
        const requirementKey = canonicalKey(mapping.requiredSkill);

        if (
          coveredKeys.has(requirementKey) ||
          mappingByRequirement.has(requirementKey)
        ) {
          continue;
        }

        mappingByRequirement.set(requirementKey, mapping);
      }

      const evidenceMappings = [...mappingByRequirement.values()];
      const evidenceCount = coveredSkills.length + evidenceMappings.length;
      const exactStrongThreshold = Math.min(2, candidate.required_skills.length);
      const totalStrongThreshold = Math.min(3, candidate.required_skills.length);
      const directStrongEvidence =
        candidate.similarity >= MIN_STRONG_SIMILARITY &&
        (coveredSkills.length >= exactStrongThreshold ||
          (evidenceCount >= totalStrongThreshold &&
            coveredSkills.length > 0));
      const transitionStrength = transitionFoundations
        .map(({ strength }) => strength)
        .sort((left, right) => right - left)
        .slice(0, 4)
        .reduce((total, strength) => total + strength ** 2, 0);
      const seniorityKey = canonicalKey(candidate.seniority ?? "");
      const isSeniorRole = seniorityKey === "senior";
      const seniorEntryBarrier =
        isSeniorRole && coveredSkills.length < Math.min(2, candidate.required_skills.length);
      const transitionStrongEvidence =
        !seniorEntryBarrier &&
        transitionFoundations.length >= 2 &&
        transitionStrength >= 1.2;
      const strongEvidence =
        !seniorEntryBarrier && (directStrongEvidence || transitionStrongEvidence);
      const directExploratoryEvidence =
        !seniorEntryBarrier &&
        candidate.similarity >= MIN_EXPLORATORY_SIMILARITY &&
        evidenceCount >= 1;
      const transitionExploratoryEvidence =
        !seniorEntryBarrier && transitionFoundations.length >= 1;
      const exploratoryEvidence =
        directExploratoryEvidence || transitionExploratoryEvidence;

      if (!strongEvidence && !exploratoryEvidence) {
        return [];
      }

      const fitTier: MatchFitTier = strongEvidence ? "strong" : "exploratory";
      const requirementLabel = evidenceCount === 1 ? "requirement" : "requirements";
      const foundationLabel =
        transitionFoundations.length === 1 ? "foundation" : "foundations";
      const foundationVerb =
        transitionFoundations.length === 1 ? "supports" : "support";
      const fitExplanation = transitionFoundations.length > 0
        ? `${transitionFoundations.length} grounded transferable ${foundationLabel} ${foundationVerb} this pathway; ${coveredSkills.length} of ${candidate.required_skills.length} current role requirements are covered exactly.`
        : fitTier === "strong"
          ? `${evidenceCount} of ${candidate.required_skills.length} ${requirementLabel} have grounded exact or transferable evidence.`
          : `${evidenceCount} of ${candidate.required_skills.length} ${requirementLabel} have grounded evidence; treat this as an exploratory pathway.`;
      const rankScore =
        (fitTier === "strong" ? 1000 : 0) +
        coveredSkills.length * 180 +
        evidenceMappings.length * 90 +
        transitionStrength * 100 +
        candidate.similarity * 50 +
        (seniorityKey === "trainee" ? 80 : 0) +
        (seniorityKey === "intern" ? 70 : 0) +
        (seniorityKey === "junior" ? 60 : 0);

      return [{
        role: {
          ...(candidate.job_id ? { job_id: candidate.job_id } : {}),
          job_title: candidate.job_title,
          ...(candidate.industry_sector
            ? { industry_sector: candidate.industry_sector }
            : {}),
          required_skills: candidate.required_skills,
          ...(candidate.raw_description
            ? { raw_description: candidate.raw_description }
            : {}),
          ...(candidate.profile_key ? { profile_key: candidate.profile_key } : {}),
          ...(candidate.role_family ? { role_family: candidate.role_family } : {}),
          ...(candidate.specialization
            ? { specialization: candidate.specialization }
            : {}),
          ...(candidate.seniority ? { seniority: candidate.seniority } : {}),
          ...(candidate.supporting_skills
            ? { supporting_skills: candidate.supporting_skills }
            : {}),
          ...(candidate.source_count ? { source_count: candidate.source_count } : {}),
          ...(candidate.dataset_version
            ? { dataset_version: candidate.dataset_version }
            : {}),
          fitTier,
          fitExplanation,
          coveredRequirementCount: coveredSkills.length,
          coveredRequirements: coveredSkills,
          transferableRequirementCount: evidenceMappings.length,
          transitionFoundationCount: transitionFoundations.length,
          transitionFoundations,
          totalRequirementCount: candidate.required_skills.length,
          evidenceMappings,
        },
        rankScore,
      }];
    })
    .sort((left, right) => right.rankScore - left.rankScore);
  const selectedRoles: CalibratedMatchedRole[] = [];
  const seenSpecializations = new Set<string>();
  const familyCounts = new Map<string, number>();

  for (const { role } of rankedRoles) {
    const specializationKey = canonicalKey(
      role.specialization ?? role.job_title,
    );
    const familyKey = canonicalKey(role.role_family ?? role.job_title);

    if (seenSpecializations.has(specializationKey)) continue;
    if ((familyCounts.get(familyKey) ?? 0) >= 2) continue;

    selectedRoles.push(role);
    seenSpecializations.add(specializationKey);
    familyCounts.set(familyKey, (familyCounts.get(familyKey) ?? 0) + 1);

    if (selectedRoles.length === MAX_VISIBLE_ROLES) break;
  }

  return selectedRoles;
}

export function validateApprovedRoleEvidence(
  evidenceMappings: RoleEvidenceMapping[],
  extractedSkills: string[],
  requiredSkills: string[],
  userBio: string,
) {
  const extractedByKey = new Map(
    extractedSkills.map((skill) => [canonicalKey(skill), skill]),
  );
  const requiredByKey = new Map(
    requiredSkills.map((skill) => [canonicalKey(skill), skill]),
  );
  const approvedByRequirement = new Map<string, RoleEvidenceMapping>();

  for (const mapping of evidenceMappings) {
    const userSkill = extractedByKey.get(canonicalKey(mapping.userSkill));
    const requiredSkill = requiredByKey.get(canonicalKey(mapping.requiredSkill));

    if (!requiredSkill) continue;

    if (
      !userSkill ||
      !isGroundedPhrase(userBio, mapping.sourceEvidence) ||
      canonicalKey(userSkill) === canonicalKey(requiredSkill)
    ) {
      throw new Error("Selected role contains ungrounded transferable evidence.");
    }

    rejectUnsafeRelationship(userSkill, requiredSkill);
    const requiredKey = canonicalKey(requiredSkill);

    if (approvedByRequirement.has(requiredKey)) {
      throw new Error("Selected role contains duplicate transferable evidence.");
    }

    approvedByRequirement.set(requiredKey, {
      ...mapping,
      userSkill,
      requiredSkill,
    });
  }

  return approvedByRequirement;
}
