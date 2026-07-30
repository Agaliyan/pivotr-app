import assert from "node:assert/strict";
import test from "node:test";
import { convertToReactFlow, type RoadmapAnalysis } from "./adapter";
import {
  findExactCoveredSkills,
  preserveProficiencyQualifiers,
  validateRoadmapResponse,
} from "./roadmap";

const extractedSkills = [
  "Client Communication",
  "Basic SQL",
  "Vendor Negotiation",
];
const requiredSkills = [
  "Stakeholder Reporting",
  "Advanced SQL",
  "Power BI",
  "Python",
];

const semanticFixture = {
  coveredSkills: [],
  gapPaths: [
    {
      gapSkill: "Stakeholder Reporting",
      transferableSkill: "Client Communication",
      reasoning:
        "Client communication directly supports clear stakeholder reporting.",
      milestone: {
        title: "Present a stakeholder insight brief",
        description:
          "Turn a small analysis into a five-slide decision brief and present it.",
      },
    },
    {
      gapSkill: "Advanced SQL",
      transferableSkill: "Basic SQL",
      reasoning: "Basic SQL is the direct foundation for advanced querying.",
      milestone: {
        title: "Complete an advanced query portfolio",
        description:
          "Publish queries using joins, CTEs, window functions, and query plans.",
      },
    },
    {
      gapSkill: "Power BI",
      transferableSkill: null,
      reasoning: null,
      milestone: {
        title: "Publish an interactive operations dashboard",
        description:
          "Model a dataset and publish a dashboard with measures and drill-downs.",
      },
    },
    {
      gapSkill: "Python",
      transferableSkill: null,
      reasoning: null,
      milestone: {
        title: "Automate a repeatable data workflow",
        description:
          "Write and document a Python script that cleans and exports a dataset.",
      },
    },
  ],
};

test("skill extraction preserves proficiency qualifiers from both example bios", () => {
  const medicalBio =
    "Self-taught basic SQL queries and looking to transition into healthcare data analytics.";
  const designerBio =
    "Tweaking landing page layouts using basic HTML and CSS.";

  assert.deepEqual(
    preserveProficiencyQualifiers(medicalBio, [
      "SQL",
      "Quality Control",
    ]),
    ["Basic SQL", "Quality Control"],
  );
  assert.deepEqual(
    preserveProficiencyQualifiers(designerBio, ["HTML/CSS", "Figma"]),
    ["Basic HTML/CSS", "Figma"],
  );
});

test("exact role skills are covered before AI classification", () => {
  const designerSkills = [
    "UI design",
    "Figma",
    "Photoshop",
    "Basic HTML/CSS",
    "user research",
    "visual hierarchy",
    "user empathy",
  ];
  const designerRequirements = [
    "Figma",
    "Wireframing",
    "User Research",
    "Prototyping",
    "Design Systems",
  ];
  const coveredSkills = findExactCoveredSkills(
    designerSkills,
    designerRequirements,
  );

  assert.deepEqual(coveredSkills, [
    {
      requiredSkill: "Figma",
      evidenceSkill: "Figma",
    },
    {
      requiredSkill: "User Research",
      evidenceSkill: "user research",
    },
  ]);
  assert.equal(
    findExactCoveredSkills(["Basic SQL"], ["SQL"]).length,
    0,
  );
});

test("validator accepts grounded semantic paths and preserves exact labels", () => {
  const result = validateRoadmapResponse(
    semanticFixture,
    extractedSkills,
    requiredSkills,
  );

  assert.deepEqual(
    result.gapPaths.map((path) => path.gapSkill),
    requiredSkills,
  );
  assert.equal(
    result.gapPaths[0].transferableSkill,
    "Client Communication",
  );
  assert.equal(result.gapPaths[1].transferableSkill, "Basic SQL");
});

test("adapter creates only explicit semantic edges and complete onward paths", () => {
  const analysis: RoadmapAnalysis = {
    transferableSkills: extractedSkills,
    ...validateRoadmapResponse(
      semanticFixture,
      extractedSkills,
      requiredSkills,
    ),
  };
  const graph = convertToReactFlow(analysis, "BI Analyst");
  const transferableNodes = graph.nodes.filter(
    (node) => node.data.kind === "transferable",
  );
  const gapNodes = graph.nodes.filter((node) => node.data.kind === "gap");
  const milestoneNodes = graph.nodes.filter(
    (node) => node.data.kind === "milestone",
  );
  const roleNode = graph.nodes.find((node) => node.data.kind === "role");

  assert.equal(transferableNodes.length, 2);
  assert.equal(gapNodes.length, 4);
  assert.equal(milestoneNodes.length, 4);
  assert.ok(roleNode);
  assert.equal(
    graph.nodes.some((node) =>
      String(node.data.label).includes("Data Fundamentals"),
    ),
    false,
  );
  assert.equal(
    graph.nodes.some((node) =>
      String(node.data.label).includes("Vendor Negotiation"),
    ),
    false,
  );

  const clientNode = transferableNodes.find((node) =>
    String(node.data.label).includes("Client Communication"),
  );
  const sqlNode = transferableNodes.find((node) =>
    String(node.data.label).includes("Basic SQL"),
  );
  const reportingGap = gapNodes.find((node) =>
    String(node.data.label).includes("Stakeholder Reporting"),
  );
  const advancedSqlGap = gapNodes.find((node) =>
    String(node.data.label).includes("Advanced SQL"),
  );

  assert.ok(clientNode && sqlNode && reportingGap && advancedSqlGap);
  assert.deepEqual(
    graph.edges
      .filter((edge) => edge.source === clientNode.id)
      .map((edge) => edge.target),
    [reportingGap.id],
  );
  assert.deepEqual(
    graph.edges
      .filter((edge) => edge.source === sqlNode.id)
      .map((edge) => edge.target),
    [advancedSqlGap.id],
  );

  for (const gapNode of gapNodes) {
    const milestoneEdge = graph.edges.find(
      (edge) => edge.source === gapNode.id,
    );

    assert.ok(milestoneEdge);
    assert.ok(
      milestoneNodes.some((node) => node.id === milestoneEdge.target),
    );
  }

  for (const milestoneNode of milestoneNodes) {
    assert.ok(
      graph.edges.some(
        (edge) =>
          edge.source === milestoneNode.id && edge.target === roleNode.id,
      ),
    );
  }

  assert.equal(
    graph.edges.some((edge) => "markerEnd" in edge),
    false,
  );
  assert.deepEqual(
    gapNodes.map((node) => node.position.y),
    milestoneNodes.map((node) => node.position.y),
  );
});

test("adapter explains a fully unmapped roadmap without inventing skill edges", () => {
  const analysis: RoadmapAnalysis = {
    transferableSkills: ["Spatial Data Collection", "Introductory Python"],
    coveredSkills: [],
    gapPaths: [
      {
        gapSkill: "AWS",
        transferableSkill: null,
        reasoning: null,
        milestone: {
          title: "Deploy a sample service to Elastic Beanstalk",
          description: "Package and deploy a small web service to AWS.",
        },
      },
      {
        gapSkill: "Docker",
        transferableSkill: null,
        reasoning: null,
        milestone: {
          title: "Containerize a small web service",
          description: "Create and document a production-ready Docker image.",
        },
      },
    ],
  };
  const graph = convertToReactFlow(analysis, "Associate DevOps Engineer");
  const foundationNote = graph.nodes.find(
    (node) => node.data.kind === "foundation-note",
  );

  assert.ok(foundationNote);
  assert.equal(
    graph.nodes.filter((node) => node.data.kind === "transferable").length,
    0,
  );
  assert.equal(
    graph.edges.some(
      (edge) =>
        edge.source === foundationNote.id || edge.target === foundationNote.id,
    ),
    false,
  );
  assert.equal(
    graph.edges.filter((edge) => edge.id.startsWith("gap-milestone-")).length,
    2,
  );
  assert.equal(
    graph.edges.filter((edge) => edge.id.startsWith("milestone-role-")).length,
    2,
  );
});

test("validator rejects invented skills, duplicate classifications, and self-gaps", () => {
  assert.throws(
    () =>
      validateRoadmapResponse(
        {
          coveredSkills: [],
          gapPaths: [
            {
              ...semanticFixture.gapPaths[0],
              gapSkill: "Invented Skill",
            },
          ],
        },
        extractedSkills,
        ["Stakeholder Reporting"],
      ),
    /not grounded/,
  );

  assert.throws(
    () =>
      validateRoadmapResponse(
        {
          coveredSkills: [
            {
              requiredSkill: "Advanced SQL",
              evidenceSkill: "Basic SQL",
            },
          ],
          gapPaths: [
            {
              ...semanticFixture.gapPaths[1],
              gapSkill: "Advanced SQL",
            },
          ],
        },
        extractedSkills,
        ["Advanced SQL"],
      ),
    /classified more than once/,
  );

  assert.throws(
    () =>
      validateRoadmapResponse(
        {
          coveredSkills: [],
          gapPaths: [
            {
              gapSkill: "Basic SQL",
              transferableSkill: "Basic SQL",
              reasoning: "The same skill supports itself.",
              milestone: {
                title: "Ship a query portfolio",
                description: "Publish a documented set of SQL queries.",
              },
            },
          ],
        },
        ["Basic SQL"],
        ["Basic SQL"],
      ),
    /cannot be both/,
  );
});

test("validator rejects generic Build skill milestones", () => {
  assert.throws(
    () =>
      validateRoadmapResponse(
        {
          coveredSkills: [],
          gapPaths: [
            {
              gapSkill: "Power BI",
              transferableSkill: null,
              reasoning: null,
              milestone: {
                title: "Build Power BI",
                description: "Complete a Power BI exercise.",
              },
            },
          ],
        },
        extractedSkills,
        ["Power BI"],
      ),
    /concrete deliverable/,
  );
});

test("validator rejects lower-proficiency evidence as full role coverage", () => {
  assert.throws(
    () =>
      validateRoadmapResponse(
        {
          coveredSkills: [
            {
              requiredSkill: "SQL",
              evidenceSkill: "Basic SQL",
            },
          ],
          gapPaths: [],
        },
        ["Basic SQL"],
        ["SQL"],
      ),
    /cannot fully cover/,
  );
});

test("Data Engineer analysis cannot exceed or invent role requirements", () => {
  const dataEngineerSkills = [
    "Python",
    "SQL",
    "Apache Spark",
    "ETL Pipelines",
    "Data Warehousing",
  ];
  const result = validateRoadmapResponse(
    {
      coveredSkills: [],
      gapPaths: [
        {
          gapSkill: "SQL",
          transferableSkill: "Basic SQL",
          reasoning: "Basic SQL is the direct foundation for production SQL.",
          milestone: {
            title: "Publish a production query portfolio",
            description:
              "Write and document joins, CTEs, window functions, and query plans.",
          },
        },
        {
          gapSkill: "Python",
          transferableSkill: null,
          reasoning: null,
          milestone: {
            title: "Automate a CSV quality pipeline",
            description: "Validate, clean, and export a dataset with Python.",
          },
        },
        {
          gapSkill: "Apache Spark",
          transferableSkill: null,
          reasoning: null,
          milestone: {
            title: "Process a partitioned dataset with Spark",
            description: "Run and document a local Spark transformation job.",
          },
        },
        {
          gapSkill: "ETL Pipelines",
          transferableSkill: null,
          reasoning: null,
          milestone: {
            title: "Ship a scheduled ETL workflow",
            description: "Extract, validate, transform, and load a public dataset.",
          },
        },
        {
          gapSkill: "Data Warehousing",
          transferableSkill: null,
          reasoning: null,
          milestone: {
            title: "Design an analytics warehouse model",
            description: "Create and query a documented star schema.",
          },
        },
      ],
    },
    extractedSkills,
    dataEngineerSkills,
  );

  assert.equal(result.coveredSkills.length + result.gapPaths.length, 5);
  assert.ok(
    result.gapPaths.every((path) =>
      dataEngineerSkills.includes(path.gapSkill),
    ),
  );
});
