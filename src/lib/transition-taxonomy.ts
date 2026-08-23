export type TransitionBridge = {
  roleFamilies?: readonly string[];
  specializations?: readonly string[];
  weight: number;
  reasoning: string;
  supportedRequirements: readonly string[];
};

export type TransitionCompetencyDefinition = {
  id: string;
  label: string;
  description: string;
  bridges: readonly TransitionBridge[];
};

export type GroundedTransitionCompetency = {
  competencyId: string;
  competency: string;
  evidence: string;
};

export type TransitionRole = {
  role_family?: string;
  specialization?: string;
  required_skills: string[];
};

export type TransitionFoundation = {
  competencyId: string;
  competency: string;
  sourceEvidence: string;
  reasoning: string;
  strength: number;
  supportedRequirements: string[];
};

export const TRANSITION_TAXONOMY_VERSION = "transition-v1-2026-08-24";

export const TRANSITION_COMPETENCIES: readonly TransitionCompetencyDefinition[] = [
  {
    id: "quality-verification",
    label: "Quality Verification",
    description:
      "Checking work against standards, detecting defects, recording quality results, or maintaining consistent outputs.",
    bridges: [
      {
        specializations: ["quality-assurance"],
        weight: 1,
        reasoning:
          "Experience verifying outputs against standards is a direct foundation for structured software quality assurance.",
        supportedRequirements: ["Manual Testing", "Regression Testing", "UAT"],
      },
      {
        specializations: ["business-analysis", "implementation-consulting"],
        weight: 0.55,
        reasoning:
          "Quality verification supports acceptance-focused analysis and implementation validation.",
        supportedRequirements: ["UAT"],
      },
    ],
  },
  {
    id: "process-compliance",
    label: "Process and SOP Compliance",
    description:
      "Following or enforcing standard operating procedures, documented controls, safety rules, or regulated workflows.",
    bridges: [
      {
        specializations: ["quality-assurance"],
        weight: 0.82,
        reasoning:
          "Disciplined SOP execution supports repeatable test procedures and regression checks.",
        supportedRequirements: ["Manual Testing", "Regression Testing"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.62,
        reasoning:
          "Process compliance supports controlled system implementation and user acceptance work.",
        supportedRequirements: ["UAT"],
      },
    ],
  },
  {
    id: "problem-investigation",
    label: "Problem Investigation",
    description:
      "Investigating discrepancies, recurring problems, unusual cases, failures, or their likely causes.",
    bridges: [
      {
        specializations: ["technical-support"],
        weight: 1,
        reasoning:
          "Evidence-based problem investigation is a direct foundation for technical troubleshooting and support triage.",
        supportedRequirements: ["Troubleshooting", "Technical Support"],
      },
      {
        specializations: ["quality-assurance"],
        weight: 0.78,
        reasoning:
          "Investigating failures and recurring defects supports exploratory testing and defect analysis.",
        supportedRequirements: ["Manual Testing", "Regression Testing"],
      },
    ],
  },
  {
    id: "customer-issue-resolution",
    label: "Customer Issue Resolution",
    description:
      "Understanding customer problems, resolving service issues, explaining procedures, or escalating complex cases.",
    bridges: [
      {
        specializations: ["technical-support"],
        weight: 0.96,
        reasoning:
          "Resolving and escalating customer issues transfers directly to structured technical support workflows.",
        supportedRequirements: ["Technical Support", "Troubleshooting"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.64,
        reasoning:
          "Explaining procedures and resolving user concerns supports client-facing system implementation.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "process-improvement",
    label: "Process Improvement",
    description:
      "Redesigning workflows, reducing waste, improving efficiency, or preventing recurring operational problems.",
    bridges: [
      {
        specializations: ["workflow-automation"],
        weight: 0.98,
        reasoning:
          "Improving repeatable workflows is a direct foundation for identifying and designing automation opportunities.",
        supportedRequirements: ["Workflow Automation"],
      },
      {
        specializations: ["business-analysis"],
        weight: 0.82,
        reasoning:
          "Process improvement provides a strong foundation for analysing current workflows and defining better future states.",
        supportedRequirements: ["Business Analysis"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.72,
        reasoning:
          "Process improvement supports translating operational needs into system changes.",
        supportedRequirements: ["Business Analysis"],
      },
    ],
  },
  {
    id: "process-documentation",
    label: "Process Documentation",
    description:
      "Creating or maintaining procedures, policies, operational reports, audit records, or structured documentation.",
    bridges: [
      {
        specializations: ["business-analysis"],
        weight: 0.86,
        reasoning:
          "Documenting operational processes supports formal requirements and functional documentation.",
        supportedRequirements: ["FRD", "Business Analysis"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.72,
        reasoning:
          "Clear process documentation supports implementation discovery, configuration, and handover.",
        supportedRequirements: ["Business Analysis"],
      },
      {
        specializations: ["quality-assurance"],
        weight: 0.55,
        reasoning:
          "Structured documentation supports reproducible test evidence and defect records.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "requirements-discovery",
    label: "Requirements Discovery",
    description:
      "Gathering needs, clarifying expectations, interviewing stakeholders, or converting requests into a defined plan.",
    bridges: [
      {
        specializations: ["business-analysis"],
        weight: 1,
        reasoning:
          "Gathering and clarifying stakeholder needs is a direct foundation for business analysis and requirements work.",
        supportedRequirements: ["Requirements Gathering", "Business Analysis"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.9,
        reasoning:
          "Requirements discovery directly supports understanding what a client needs from a system implementation.",
        supportedRequirements: ["Requirements Gathering", "Business Analysis"],
      },
      {
        specializations: ["ui-ux-design"],
        weight: 0.72,
        reasoning:
          "Clarifying user needs provides a foundation for structured user research.",
        supportedRequirements: ["User Research"],
      },
    ],
  },
  {
    id: "stakeholder-coordination",
    label: "Stakeholder Coordination",
    description:
      "Coordinating clients, suppliers, departments, parents, managers, or other groups with different needs.",
    bridges: [
      {
        roleFamilies: ["Business Analysis and Product"],
        weight: 0.68,
        reasoning:
          "Coordinating groups with different needs supports stakeholder-facing product and analysis work.",
        supportedRequirements: [],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.76,
        reasoning:
          "Cross-group coordination is a strong foundation for client-facing implementation delivery.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "project-coordination",
    label: "Project Coordination",
    description:
      "Managing schedules, deadlines, budgets, dependencies, vendors, or delivery activities across a project.",
    bridges: [
      {
        specializations: ["implementation-consulting"],
        weight: 0.86,
        reasoning:
          "Coordinating delivery activities supports structured technology implementation work.",
        supportedRequirements: [],
      },
      {
        specializations: ["business-analysis"],
        weight: 0.62,
        reasoning:
          "Project coordination supports organised stakeholder discovery and change delivery.",
        supportedRequirements: [],
      },
      {
        specializations: ["workflow-automation"],
        weight: 0.58,
        reasoning:
          "Managing dependencies and repeatable hand-offs helps identify workflows suitable for automation.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "structured-records",
    label: "Structured Records and Data Handling",
    description:
      "Maintaining accurate records, reconciling data, managing structured information, or protecting data quality.",
    bridges: [
      {
        specializations: ["data-engineering"],
        weight: 0.76,
        reasoning:
          "Accurate structured data handling provides a foundation for understanding data quality and movement.",
        supportedRequirements: ["ETL"],
      },
      {
        specializations: ["business-analysis"],
        weight: 0.64,
        reasoning:
          "Maintaining reliable business records supports evidence-based process analysis.",
        supportedRequirements: ["Business Analysis"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.58,
        reasoning:
          "Structured record management supports data preparation and validation during system implementation.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "inventory-logistics",
    label: "Inventory and Logistics Operations",
    description:
      "Tracking stock or goods, coordinating supply movement, reconciling inventory, or managing operational hand-offs.",
    bridges: [
      {
        specializations: ["workflow-automation"],
        weight: 0.78,
        reasoning:
          "Inventory and logistics workflows contain repeatable hand-offs that are strong candidates for automation.",
        supportedRequirements: ["Workflow Automation"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.74,
        reasoning:
          "Operational knowledge of inventory flows provides a foundation for ERP implementation work.",
        supportedRequirements: ["ERP"],
      },
    ],
  },
  {
    id: "teaching-mentoring",
    label: "Teaching and Knowledge Transfer",
    description:
      "Explaining complex information, training others, preparing learning material, mentoring, or adapting guidance to different needs.",
    bridges: [
      {
        specializations: ["technical-support"],
        weight: 0.8,
        reasoning:
          "Explaining complex information clearly supports user guidance and technical support communication.",
        supportedRequirements: ["Technical Support"],
      },
      {
        specializations: ["implementation-consulting"],
        weight: 0.76,
        reasoning:
          "Training and adapting guidance are strong foundations for user onboarding during system implementation.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "user-research-empathy",
    label: "User Research and Empathy",
    description:
      "Interviewing people, observing behaviour, running surveys, identifying needs, or adapting services from user feedback.",
    bridges: [
      {
        specializations: ["ui-ux-design"],
        weight: 1,
        reasoning:
          "Interviewing, observing, and synthesising user needs directly support user research practice.",
        supportedRequirements: ["User Research", "UI/UX"],
      },
      {
        specializations: ["business-analysis"],
        weight: 0.76,
        reasoning:
          "Understanding people through structured interviews supports requirements discovery.",
        supportedRequirements: ["Requirements Gathering"],
      },
    ],
  },
  {
    id: "visual-communication",
    label: "Visual Communication",
    description:
      "Creating layouts or visual assets using hierarchy, typography, composition, or audience-centred design decisions.",
    bridges: [
      {
        specializations: ["ui-ux-design"],
        weight: 1,
        reasoning:
          "Visual hierarchy and audience-centred layout work provide a direct foundation for interface design.",
        supportedRequirements: ["UI/UX", "Wireframing"],
      },
      {
        specializations: ["frontend-web", "web-development"],
        weight: 0.56,
        reasoning:
          "Visual layout experience supports the presentation layer of web interfaces, while implementation remains a technical gap.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "operational-coordination",
    label: "Operational Coordination",
    description:
      "Coordinating people and tasks during daily operations, handling changing priorities, or keeping time-sensitive work moving.",
    bridges: [
      {
        specializations: ["implementation-consulting"],
        weight: 0.67,
        reasoning:
          "Operational coordination supports the organised execution needed during system rollouts.",
        supportedRequirements: [],
      },
      {
        specializations: ["workflow-automation"],
        weight: 0.62,
        reasoning:
          "Hands-on workflow coordination helps identify bottlenecks and automation opportunities.",
        supportedRequirements: ["Workflow Automation"],
      },
    ],
  },
  {
    id: "audit-risk-compliance",
    label: "Audit, Risk, and Compliance",
    description:
      "Conducting audits, protecting confidential records, enforcing regulations, identifying risk, or documenting compliance evidence.",
    bridges: [
      {
        specializations: ["quality-assurance"],
        weight: 0.7,
        reasoning:
          "Audit evidence and control checking support disciplined quality-assurance practice.",
        supportedRequirements: ["Manual Testing"],
      },
      {
        roleFamilies: ["Cybersecurity"],
        weight: 0.62,
        reasoning:
          "Risk and control awareness provides a domain foundation for cybersecurity governance, while security tools remain gaps.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "analytical-reporting",
    label: "Analytical Reporting",
    description:
      "Reviewing performance, identifying patterns, preparing management reports, or using evidence to support decisions.",
    bridges: [
      {
        specializations: ["business-analysis"],
        weight: 0.8,
        reasoning:
          "Evidence-based reporting provides a foundation for analysing business problems and communicating findings.",
        supportedRequirements: ["Business Analysis"],
      },
      {
        specializations: ["data-engineering"],
        weight: 0.5,
        reasoning:
          "Working with operational evidence provides context for data systems, while engineering methods remain technical gaps.",
        supportedRequirements: [],
      },
    ],
  },
  {
    id: "resource-leadership",
    label: "Resource and Team Leadership",
    description:
      "Allocating people or resources, supervising teams, delegating work, coaching staff, or maintaining delivery under pressure.",
    bridges: [
      {
        specializations: ["implementation-consulting"],
        weight: 0.58,
        reasoning:
          "Coordinating people and resources supports implementation delivery, though system knowledge must still be learned.",
        supportedRequirements: [],
      },
      {
        roleFamilies: ["Business Analysis and Product"],
        weight: 0.5,
        reasoning:
          "Team coordination supports stakeholder-facing analysis and change work.",
        supportedRequirements: [],
      },
    ],
  },
] as const;

const DEFINITIONS_BY_ID = new Map(
  TRANSITION_COMPETENCIES.map((competency) => [competency.id, competency]),
);

function canonicalKey(value: string | undefined) {
  return value?.toLowerCase().trim().replace(/\s+/g, " ") ?? "";
}

function bridgeMatchesRole(bridge: TransitionBridge, role: TransitionRole) {
  const familyKey = canonicalKey(role.role_family);
  const specializationKey = canonicalKey(role.specialization);
  const familyMatch = bridge.roleFamilies?.some(
    (family) => canonicalKey(family) === familyKey,
  );
  const specializationMatch = bridge.specializations?.some(
    (specialization) => canonicalKey(specialization) === specializationKey,
  );

  return Boolean(familyMatch || specializationMatch);
}

export function getTransitionCompetencyDefinition(id: string) {
  return DEFINITIONS_BY_ID.get(id.trim().toLowerCase());
}

export function transitionCompetencyPromptCatalog() {
  return TRANSITION_COMPETENCIES.map(({ id, label, description }) => ({
    id,
    label,
    description,
  }));
}

export function findTransitionFoundations(
  competencies: GroundedTransitionCompetency[],
  role: TransitionRole,
): TransitionFoundation[] {
  return competencies.flatMap((evidence) => {
    const definition = getTransitionCompetencyDefinition(evidence.competencyId);

    if (!definition) return [];

    const matchingBridges = definition.bridges.filter((bridge) =>
      bridgeMatchesRole(bridge, role),
    );

    if (matchingBridges.length === 0) return [];

    const bestBridge = matchingBridges.reduce((best, bridge) =>
      bridge.weight > best.weight ? bridge : best,
    );
    const supportedRequirementKeys = new Set(
      matchingBridges.flatMap((bridge) =>
        bridge.supportedRequirements.map(canonicalKey),
      ),
    );

    return [{
      competencyId: definition.id,
      competency: definition.label,
      sourceEvidence: evidence.evidence,
      reasoning: bestBridge.reasoning,
      strength: bestBridge.weight,
      supportedRequirements: role.required_skills.filter((requirement) =>
        supportedRequirementKeys.has(canonicalKey(requirement)),
      ),
    }];
  });
}
