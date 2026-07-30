import { Position, type Edge, type Node } from "@xyflow/react";

export type CoveredSkill = {
  requiredSkill: string;
  evidenceSkill: string;
};

export type RoadmapMilestone = {
  title: string;
  description: string;
};

export type GapPath = {
  gapSkill: string;
  transferableSkill: string | null;
  reasoning: string | null;
  milestone: RoadmapMilestone;
};

export type RoadmapAnalysis = {
  transferableSkills: string[];
  coveredSkills: CoveredSkill[];
  gapPaths: GapPath[];
};

export type CareerMapNodeData = {
  label: string;
  description?: string;
  kind: "transferable" | "foundation-note" | "gap" | "milestone" | "role";
};

export type CareerMapNode = Node<CareerMapNodeData>;
export type CareerMapEdge = Edge;

export type ReactFlowGraph = {
  nodes: CareerMapNode[];
  edges: CareerMapEdge[];
};

const TRANSFERABLE_X = 50;
const GAP_X = 350;
const MILESTONE_X = 680;
const ROLE_X = 1000;
const TOP_PADDING = 90;
const ROW_Y_GAP = 160;
const MOCHA = "#1A1614";
const TAUPE = "#292524";
const CREAM = "#F5F5F0";
const AMBER = "#D97706";
const GAP_AMBER = "#F59E0B";

function canonicalKey(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

function normalizeId(value: string, fallback: string) {
  const normalized = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  return normalized || fallback;
}

function average(values: number[]) {
  if (values.length === 0) {
    return TOP_PADDING;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function buildNode(
  id: string,
  position: { x: number; y: number },
  data: CareerMapNodeData,
  style: NonNullable<CareerMapNode["style"]>,
): CareerMapNode {
  return {
    id,
    type: "default",
    position,
    data,
    style,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
  };
}

function buildTransferableNode(
  skill: string,
  index: number,
  y: number,
): CareerMapNode {
  return buildNode(
    `transferable-${index + 1}-${normalizeId(skill, String(index + 1))}`,
    { x: TRANSFERABLE_X, y },
    {
      label: `Transferable: ${skill}`,
      kind: "transferable",
    },
    {
      background: MOCHA,
      border: `1.5px solid ${AMBER}`,
      borderRadius: 8,
      color: CREAM,
      fontSize: 13,
      fontWeight: 650,
      lineHeight: 1.35,
      padding: "12px 14px",
      textAlign: "center",
      whiteSpace: "normal",
      width: 220,
    },
  );
}

function buildGapNode(path: GapPath, index: number, y: number): CareerMapNode {
  return buildNode(
    `gap-${index + 1}-${normalizeId(path.gapSkill, String(index + 1))}`,
    { x: GAP_X, y },
    {
      label: `Missing Skill Gap: ${path.gapSkill}`,
      description: path.reasoning ?? undefined,
      kind: "gap",
    },
    {
      background: TAUPE,
      border: `2px dashed ${GAP_AMBER}`,
      borderRadius: 8,
      color: CREAM,
      fontSize: 13,
      fontWeight: 700,
      lineHeight: 1.35,
      padding: "12px 14px",
      textAlign: "center",
      whiteSpace: "normal",
      width: 240,
      boxShadow: "0 0 0 1px rgba(217,119,6,0.18)",
    },
  );
}

function buildFoundationNoteNode(y: number): CareerMapNode {
  return buildNode(
    "no-direct-transferable-foundation",
    { x: TRANSFERABLE_X, y },
    {
      label: "No direct transferable foundation",
      description:
        "The extracted background contains no direct antecedent for these role requirements.",
      kind: "foundation-note",
    },
    {
      background: MOCHA,
      border: "1.5px dashed #78716C",
      borderRadius: 8,
      color: "#D6D3D1",
      fontSize: 13,
      fontWeight: 650,
      lineHeight: 1.35,
      padding: "12px 14px",
      textAlign: "center",
      whiteSpace: "normal",
      width: 220,
    },
  );
}

function buildMilestoneNode(
  path: GapPath,
  index: number,
  y: number,
): CareerMapNode {
  return buildNode(
    `milestone-${index + 1}-${normalizeId(
      path.milestone.title,
      String(index + 1),
    )}`,
    { x: MILESTONE_X, y },
    {
      label: path.milestone.title,
      description: path.milestone.description,
      kind: "milestone",
    },
    {
      background: TAUPE,
      border: `1.5px solid ${AMBER}`,
      borderRadius: 8,
      color: CREAM,
      fontSize: 13,
      fontWeight: 650,
      lineHeight: 1.4,
      padding: "13px 14px",
      textAlign: "center",
      whiteSpace: "normal",
      width: 250,
    },
  );
}

function buildRoleNode(selectedRoleTitle: string, y: number): CareerMapNode {
  return buildNode(
    "selected-role",
    { x: ROLE_X, y },
    {
      label: selectedRoleTitle,
      description: "Target role reached by completing the validated gap paths.",
      kind: "role",
    },
    {
      background: MOCHA,
      border: `2px solid ${AMBER}`,
      borderRadius: 8,
      color: CREAM,
      fontSize: 15,
      fontWeight: 750,
      lineHeight: 1.35,
      padding: "17px 18px",
      textAlign: "center",
      whiteSpace: "normal",
      width: 230,
      boxShadow: "0 0 18px rgba(217,119,6,0.22)",
    },
  );
}

function buildEdge(
  id: string,
  source: string,
  target: string,
): CareerMapEdge {
  return {
    id,
    source,
    target,
    animated: true,
    type: "smoothstep",
    style: {
      stroke: AMBER,
      strokeWidth: 2.25,
    },
  };
}

function orderGapPaths(data: RoadmapAnalysis) {
  const transferableOrder = new Map(
    data.transferableSkills.map((skill, index) => [canonicalKey(skill), index]),
  );

  return data.gapPaths
    .map((path, index) => ({ path, index }))
    .sort((left, right) => {
      const leftOrder = left.path.transferableSkill
        ? (transferableOrder.get(canonicalKey(left.path.transferableSkill)) ??
          Number.MAX_SAFE_INTEGER - 1)
        : Number.MAX_SAFE_INTEGER;
      const rightOrder = right.path.transferableSkill
        ? (transferableOrder.get(canonicalKey(right.path.transferableSkill)) ??
          Number.MAX_SAFE_INTEGER - 1)
        : Number.MAX_SAFE_INTEGER;

      return leftOrder - rightOrder || left.index - right.index;
    })
    .map(({ path }) => path);
}

export function convertToReactFlow(
  data: RoadmapAnalysis,
  selectedRoleTitle = "Selected Tech Role",
): ReactFlowGraph {
  const gapPaths = orderGapPaths(data);
  const rowYPositions = gapPaths.map(
    (_, index) => TOP_PADDING + index * ROW_Y_GAP,
  );
  const gapNodes = gapPaths.map((path, index) =>
    buildGapNode(path, index, rowYPositions[index]),
  );
  const milestoneNodes = gapPaths.map((path, index) =>
    buildMilestoneNode(path, index, rowYPositions[index]),
  );
  const rowsByTransferable = new Map<string, number[]>();
  const transferableLabelByKey = new Map<string, string>();

  for (const [index, path] of gapPaths.entries()) {
    if (!path.transferableSkill) {
      continue;
    }

    const key = canonicalKey(path.transferableSkill);
    const rows = rowsByTransferable.get(key) ?? [];

    rows.push(index);
    rowsByTransferable.set(key, rows);
    transferableLabelByKey.set(key, path.transferableSkill);
  }

  const transferableKeys = [...rowsByTransferable.keys()];
  const transferableNodes = transferableKeys.map((key, index) => {
    const connectedRows = rowsByTransferable.get(key) ?? [];
    const y = average(
      connectedRows.map((rowIndex) => rowYPositions[rowIndex]),
    );

    return buildTransferableNode(
      transferableLabelByKey.get(key) ?? key,
      index,
      y,
    );
  });
  const transferableNodeByKey = new Map(
    transferableKeys.map((key, index) => [key, transferableNodes[index]]),
  );
  const roleY = average(rowYPositions);
  const roleNode = buildRoleNode(selectedRoleTitle, roleY);
  const foundationNoteNode =
    gapPaths.length > 0 && transferableNodes.length === 0
      ? buildFoundationNoteNode(roleY)
      : null;
  const edges: CareerMapEdge[] = [];

  for (const [index, path] of gapPaths.entries()) {
    const gapNode = gapNodes[index];
    const milestoneNode = milestoneNodes[index];

    if (path.transferableSkill) {
      const transferableNode = transferableNodeByKey.get(
        canonicalKey(path.transferableSkill),
      );

      if (transferableNode) {
        edges.push(
          buildEdge(
            `transferable-gap-${index + 1}`,
            transferableNode.id,
            gapNode.id,
          ),
        );
      }
    }

    edges.push(
      buildEdge(
        `gap-milestone-${index + 1}`,
        gapNode.id,
        milestoneNode.id,
      ),
      buildEdge(
        `milestone-role-${index + 1}`,
        milestoneNode.id,
        roleNode.id,
      ),
    );
  }

  return {
    nodes: [
      ...transferableNodes,
      ...(foundationNoteNode ? [foundationNoteNode] : []),
      ...gapNodes,
      ...milestoneNodes,
      roleNode,
    ],
    edges,
  };
}
