"use client";

import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { Edge, Node } from "@xyflow/react";
import FlowCanvas from "@/components/FlowCanvas";
import type { RoadmapAnalysis } from "@/lib/adapter";
import GlobalHeader from "./components/GlobalHeader";

type MatchedRole = {
  job_id?: string;
  job_title: string;
  industry_sector?: string;
  required_skills: string[];
  raw_description?: string;
  matchPercentage: number;
  coveredRequirementCount: number;
  totalRequirementCount: number;
};

type MatchResponse = {
  extractedSkills: string[];
  matchedRoles: MatchedRole[];
  error?: string;
};

type GenerateResponse = {
  nodes: Node[];
  edges: Edge[];
  analysis: RoadmapAnalysis;
  selectedRole: MatchedRole;
  error?: string;
};

type ProductStep = "input" | "matches" | "roadmap";
const ROADMAP_CACHE_VERSION = "roadmap-v2";

function roleKey(role: MatchedRole, index: number) {
  return role.job_id ?? `${role.job_title}-${index}`;
}

function roadmapCacheKey(
  userBio: string,
  extractedSkills: string[],
  role: MatchedRole,
) {
  return JSON.stringify({
    version: ROADMAP_CACHE_VERSION,
    userBio: userBio.trim(),
    extractedSkills,
    roleId: role.job_id,
    roleTitle: role.job_title,
    requiredSkills: role.required_skills,
  });
}

function uniqueMappedFoundations(analysis: RoadmapAnalysis) {
  const seen = new Set<string>();

  return analysis.gapPaths.flatMap((path) => {
    const skill = path.transferableSkill;
    const key = skill?.toLowerCase().trim();

    if (!skill || !key || seen.has(key)) {
      return [];
    }

    seen.add(key);
    return [skill];
  });
}

export default function Home() {
  const [step, setStep] = useState<ProductStep>("input");
  const [userBio, setUserBio] = useState("");
  const [extractedSkills, setExtractedSkills] = useState<string[]>([]);
  const [matchedRoles, setMatchedRoles] = useState<MatchedRole[]>([]);
  const [selectedRole, setSelectedRole] = useState<MatchedRole | null>(null);
  const [analysis, setAnalysis] = useState<RoadmapAnalysis | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [isMatching, setIsMatching] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedRoadmapRole, setFailedRoadmapRole] =
    useState<MatchedRole | null>(null);
  const roadmapCache = useRef(new Map<string, GenerateResponse>());

  async function handleAnalyzeExperience(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userBio.trim()) {
      setErrorMessage("Paste your work experience or CV summary first.");
      return;
    }

    setIsMatching(true);
    setErrorMessage(null);
    setSelectedRole(null);
    setAnalysis(null);
    setNodes([]);
    setEdges([]);
    setFailedRoadmapRole(null);

    try {
      const response = await fetch("/api/match", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userBio,
        }),
      });
      const payload = (await response.json()) as MatchResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Experience analysis failed.");
      }

      setExtractedSkills(payload.extractedSkills);
      setMatchedRoles(payload.matchedRoles);
      setStep("matches");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Something went wrong while analyzing your experience.";

      setErrorMessage(message);
    } finally {
      setIsMatching(false);
    }
  }

  async function handleGenerateRoadmap(role: MatchedRole) {
    setErrorMessage(null);
    setSelectedRole(role);
    setFailedRoadmapRole(null);
    const cacheKey = roadmapCacheKey(userBio, extractedSkills, role);
    const cachedRoadmap = roadmapCache.current.get(cacheKey);

    if (cachedRoadmap) {
      setNodes(cachedRoadmap.nodes);
      setEdges(cachedRoadmap.edges);
      setAnalysis(cachedRoadmap.analysis);
      setStep("roadmap");
      return;
    }

    setIsGenerating(true);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userBio,
          selectedRole: role,
          extractedSkills,
        }),
      });
      const payload = (await response.json()) as GenerateResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Roadmap generation failed.");
      }

      setNodes(payload.nodes);
      setEdges(payload.edges);
      setAnalysis(payload.analysis);
      roadmapCache.current.set(cacheKey, payload);
      setFailedRoadmapRole(null);
      setStep("roadmap");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Something went wrong while generating the roadmap.";

      setErrorMessage(message);
      setFailedRoadmapRole(role);
    } finally {
      setIsGenerating(false);
    }
  }

  const usefulFoundations = analysis
    ? uniqueMappedFoundations(analysis)
    : [];

  return (
    <div className="min-h-screen bg-[#1A1614] text-stone-100">
      <GlobalHeader />

      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-8">
        {errorMessage ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-amber-700/40 bg-amber-700/10 px-5 py-4 text-sm leading-6 text-amber-100 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{errorMessage}</span>
            {failedRoadmapRole ? (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerateRoadmap(failedRoadmapRole)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-600/60 bg-[#1A1614] px-4 py-2 text-sm font-semibold text-amber-100 transition-colors hover:border-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isGenerating ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                {isGenerating ? "Retrying" : "Retry Roadmap"}
              </button>
            ) : null}
          </div>
        ) : null}

        {step === "input" ? (
          <section className="mx-auto flex min-h-[calc(100vh-9rem)] w-full max-w-4xl flex-col items-center justify-center text-center">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-amber-600">
              Sri Lankan Tech Career Mapping
            </p>
            <h1 className="font-serif text-4xl font-bold leading-tight tracking-tight text-[#F5F5F0] md:text-5xl">
              Map Your Pivot into Sri Lanka&apos;s Tech Industry.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-stone-400">
              Paste your current work experience once. Pivotr extracts your
              transferable skills, matches local tech roles, and builds a
              focused 80/20 roadmap only after you choose a role.
            </p>

            <form className="mt-10 w-full" onSubmit={handleAnalyzeExperience}>
              <textarea
                value={userBio}
                onChange={(event) => setUserBio(event.target.value)}
                className="min-h-[240px] w-full resize-none rounded-xl border border-stone-800 bg-[#292524] p-6 text-left text-base leading-7 text-[#F5F5F0] shadow-inner outline-none transition-colors placeholder:text-stone-500 focus-visible:border-amber-700 focus-visible:ring-1 focus-visible:ring-amber-700"
                placeholder="Paste your current work experience or CV summary..."
                aria-label="Paste your current work experience or CV summary"
              />
              <button
                type="submit"
                disabled={isMatching}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-700 px-8 py-5 text-base font-semibold text-[#F5F5F0] transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isMatching ? (
                  <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-5" aria-hidden="true" />
                )}
                {isMatching ? "Analyzing Experience" : "Analyze My Experience"}
              </button>
            </form>
          </section>
        ) : null}

        {step === "matches" ? (
          <section className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
            <aside className="rounded-xl border border-stone-800/80 bg-[#292524]/70 p-6">
              <button
                type="button"
                onClick={() => setStep("input")}
                className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-stone-400 transition-colors hover:text-[#F5F5F0]"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Edit experience
              </button>

              <h2 className="font-serif text-2xl font-bold tracking-tight text-[#F5F5F0]">
                Extracted Skills
              </h2>
              <p className="mt-2 text-sm leading-6 text-stone-400">
                These are the transferable capabilities parsed from your
                background.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {extractedSkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full border border-amber-700/40 bg-amber-700/10 px-3 py-1 text-sm font-medium text-amber-100"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </aside>

            <section className="rounded-xl border border-stone-800/80 bg-[#292524]/50 p-6">
              <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h2 className="font-serif text-3xl font-bold tracking-tight text-[#F5F5F0]">
                    Matched Tech Roles
                  </h2>
                  <p className="mt-2 text-sm text-stone-400">
                    Company names are intentionally hidden. Choose a role to
                    generate the 80/20 skill gap roadmap.
                  </p>
                </div>
                <span className="text-xs font-semibold uppercase tracking-wide text-amber-600">
                  Top 3 pgvector matches
                </span>
              </div>

              <div className="grid gap-4 xl:grid-cols-3">
                {matchedRoles.map((role, index) => (
                  <article
                    key={roleKey(role, index)}
                    className="flex flex-col rounded-xl border border-stone-800/70 bg-[#1A1614] p-5"
                  >
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold text-[#F5F5F0]">
                          {role.job_title}
                        </h3>
                        <p className="mt-1 text-xs font-medium uppercase tracking-wide text-stone-500">
                          {role.industry_sector ?? "Local tech role"}
                        </p>
                      </div>
                      <span className="rounded-lg bg-amber-700/10 px-2.5 py-1 text-sm font-bold text-amber-600">
                        {role.matchPercentage}% Pivot Fit
                      </span>
                    </div>

                    <div className="mb-5 flex flex-wrap gap-2">
                      {role.required_skills.slice(0, 5).map((skill) => (
                        <span
                          key={skill}
                          className="rounded border border-stone-800 bg-[#292524] px-2 py-1 text-xs text-stone-300"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>

                    <p className="mb-5 text-xs leading-5 text-stone-400">
                      <span className="font-semibold text-stone-200">
                        {role.coveredRequirementCount}/
                        {role.totalRequirementCount}
                      </span>{" "}
                      requirements already covered
                    </p>

                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => void handleGenerateRoadmap(role)}
                      className="mt-auto inline-flex items-center justify-center rounded-lg bg-amber-700 px-4 py-3 text-sm font-semibold text-[#F5F5F0] transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isGenerating && selectedRole?.job_title === role.job_title
                        ? "Generating Roadmap"
                        : `View 80/20 Roadmap for ${role.job_title}`}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          </section>
        ) : null}

        {step === "roadmap" ? (
          <section className="flex flex-col gap-6">
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-stone-800/80 bg-[#292524]/60 p-6 lg:flex-row lg:items-end">
              <div>
                <button
                  type="button"
                  onClick={() => setStep("matches")}
                  className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-stone-400 transition-colors hover:text-[#F5F5F0]"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Back to matched roles
                </button>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-600">
                  80/20 Skill Gap Canvas
                </p>
                <h1 className="font-serif text-3xl font-bold tracking-tight text-[#F5F5F0]">
                  {selectedRole?.job_title ?? "Selected Role"}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-400">
                  Transferable skills form the existing foundation. Missing
                  skills and roadmap milestones show the focused gap to close.
                </p>
              </div>

              {selectedRole ? (
                <span className="w-max rounded-lg bg-amber-700/10 px-3 py-2 text-sm font-bold text-amber-600">
                  {selectedRole.matchPercentage}% Pivot Fit
                </span>
              ) : null}
            </div>

            <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="h-[650px] self-start rounded-xl border border-stone-800/80 bg-[#292524]/40 p-4">
                <FlowCanvas nodes={nodes} edges={edges} />
              </div>

              <aside className="rounded-xl border border-stone-800/80 bg-[#292524]/60 p-6">
                <h2 className="font-serif text-2xl font-bold tracking-tight text-[#F5F5F0]">
                  Gap Summary
                </h2>

                {analysis ? (
                  <div className="mt-5 flex flex-col gap-6">
                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-stone-200">
                        Extracted Background Skills
                      </h3>
                      <p className="mb-3 text-xs leading-5 text-stone-500">
                        All skills found in your experience. The graph uses only
                        the directly relevant foundations below.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {analysis.transferableSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full border border-amber-700/40 bg-[#1A1614] px-3 py-1 text-xs text-stone-200"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-stone-200">
                        Already Covered Requirements
                      </h3>
                      {analysis.coveredSkills.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {analysis.coveredSkills.map((skill) => (
                            <span
                              key={skill.requiredSkill}
                              className="rounded border border-stone-700 bg-[#1A1614] px-2.5 py-1.5 text-xs text-stone-300"
                            >
                              {skill.evidenceSkill} -&gt; {skill.requiredSkill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs leading-5 text-stone-500">
                          0 of {selectedRole?.required_skills.length ?? 0} role
                          requirements are already covered exactly.
                        </p>
                      )}
                    </div>

                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-stone-200">
                        Useful Foundations
                      </h3>
                      {usefulFoundations.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {usefulFoundations.map((skill) => (
                            <span
                              key={skill}
                              className="rounded-full border border-amber-700/50 bg-amber-700/10 px-3 py-1 text-xs font-medium text-amber-100"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs leading-5 text-stone-500">
                          No extracted skill has a direct enough relationship to
                          serve as a foundation for these gaps.
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-stone-200">
                          Skill Gaps to Close
                        </h3>
                        <span className="text-xs font-semibold text-amber-600">
                          {analysis.gapPaths.length} gaps
                        </span>
                      </div>
                      {analysis.gapPaths.length > 0 ? (
                        <div className="flex flex-col gap-3">
                          {analysis.gapPaths.map((path) => (
                            <div
                              key={path.gapSkill}
                              className="rounded-lg border border-stone-800 bg-[#1A1614] p-3"
                            >
                              <p className="text-xs font-semibold text-amber-100">
                                {path.transferableSkill ??
                                  "No direct transferable foundation"}{" "}
                                -&gt; {path.gapSkill}
                              </p>
                              {path.reasoning ? (
                                <p className="mt-1 text-xs leading-5 text-stone-400">
                                  {path.reasoning}
                                </p>
                              ) : null}
                              <div className="mt-3 border-t border-stone-800 pt-3">
                                <p className="text-sm font-semibold text-[#F5F5F0]">
                                  {path.milestone.title}
                                </p>
                                <p className="mt-1 text-xs leading-5 text-stone-400">
                                  {path.milestone.description}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs leading-5 text-stone-500">
                          No missing role skills were identified.
                        </p>
                      )}
                    </div>
                  </div>
                ) : null}
              </aside>
            </section>
          </section>
        ) : null}
      </main>
    </div>
  );
}
