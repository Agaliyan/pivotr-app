"use client";

import {
  ArrowLeft,
  Compass,
  FileCheck2,
  FileUp,
  Loader2,
  SearchX,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import type { Edge, Node } from "@xyflow/react";
import FlowCanvas from "@/components/FlowCanvas";
import LearningGuidePanel from "@/components/LearningGuidePanel";
import type { RoadmapAnalysis } from "@/lib/adapter";
import type { LearningGuide } from "@/lib/learning";
import type { GroundedSkillEvidence } from "@/lib/matching";
import type { PersistedMatchedRole } from "@/lib/persistence";
import { RESUME_LIMITS } from "@/lib/resume";
import type { GroundedTransitionCompetency } from "@/lib/transition-taxonomy";
import GlobalHeader from "./components/GlobalHeader";

type MatchedRole = PersistedMatchedRole;

type MatchResponse = {
  extractedSkills: string[];
  skillEvidence: GroundedSkillEvidence[];
  contextualCompetencies: GroundedTransitionCompetency[];
  matchedRoles: MatchedRole[];
  matchStatus: "grounded_matches" | "no_reliable_match";
  error?: string;
};

type GenerateResponse = {
  nodes: Node[];
  edges: Edge[];
  analysis: RoadmapAnalysis;
  selectedRole: MatchedRole;
  careerMapId?: string;
  error?: string;
};

type AccountStatusResponse = {
  authenticated: boolean;
  consentAccepted: boolean;
};

type SavedAnalysisResponse = {
  analysisId?: string;
  error?: string;
};

type SavedRoadmapResponse = {
  careerMapId?: string;
  selectedRole?: MatchedRole;
  analysis?: RoadmapAnalysis;
  nodes?: Node[];
  edges?: Edge[];
  error?: string;
};

type ResumeExtractResponse = {
  text?: string;
  totalPages?: number;
  characterCount?: number;
  fileName?: string;
  error?: string;
};

type LearningResourcesResponse = {
  guides?: LearningGuide[];
  catalogVersion?: string;
  error?: string;
};

type ProductStep = "input" | "matches" | "roadmap";
const ROADMAP_CACHE_VERSION = "roadmap-v2";

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  timeoutMessage: string,
) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(timeoutMessage);
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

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

function fitTierLabel(role: MatchedRole) {
  if (role.fitTier === "strong") return "Strong Pivot Potential";
  if (role.fitTier === "exploratory") return "Exploratory Pivot";
  return "Legacy Result";
}

export default function Home() {
  const [step, setStep] = useState<ProductStep>("input");
  const [userBio, setUserBio] = useState("");
  const [extractedSkills, setExtractedSkills] = useState<string[]>([]);
  const [skillEvidence, setSkillEvidence] = useState<GroundedSkillEvidence[]>([]);
  const [contextualCompetencies, setContextualCompetencies] = useState<
    GroundedTransitionCompetency[]
  >([]);
  const [matchedRoles, setMatchedRoles] = useState<MatchedRole[]>([]);
  const [analysisId, setAnalysisId] = useState<string | null>(null);
  const [careerMapId, setCareerMapId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<MatchedRole | null>(null);
  const [analysis, setAnalysis] = useState<RoadmapAnalysis | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [isMatching, setIsMatching] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [learningGuides, setLearningGuides] = useState<LearningGuide[]>([]);
  const [isLoadingResources, setIsLoadingResources] = useState(false);
  const [learningResourcesError, setLearningResourcesError] = useState<string | null>(null);
  const [isExtractingResume, setIsExtractingResume] = useState(false);
  const [resumeFileName, setResumeFileName] = useState<string | null>(null);
  const [resumePageCount, setResumePageCount] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedRoadmapRole, setFailedRoadmapRole] =
    useState<MatchedRole | null>(null);
  const roadmapCache = useRef(new Map<string, GenerateResponse>());
  const resumeInputRef = useRef<HTMLInputElement>(null);

  async function verifyAnalysisAccess() {
    const response = await fetchWithTimeout(
      "/api/account/status",
      { cache: "no-store" },
      12_000,
      "Account verification took too long. Check the server connection and retry.",
    );
    const status = (await response.json()) as AccountStatusResponse;

    if (!status.authenticated) {
      throw new Error("Sign in or create an account before analyzing your experience.");
    }

    if (!status.consentAccepted) {
      window.location.assign("/consent");
      return false;
    }

    return true;
  }

  async function handleAnalyzeExperience(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userBio.trim()) {
      setErrorMessage("Paste your work experience or CV summary first.");
      return;
    }

    setIsMatching(true);
    setErrorMessage(null);
    setSelectedRole(null);
    setSkillEvidence([]);
    setContextualCompetencies([]);
    setAnalysisId(null);
    setCareerMapId(null);
    setAnalysis(null);
    setNodes([]);
    setEdges([]);
    setLearningGuides([]);
    setLearningResourcesError(null);
    setFailedRoadmapRole(null);

    try {
      const canAnalyze = await verifyAnalysisAccess();
      if (!canAnalyze) return;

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

      const saveResponse = await fetch("/api/analyses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userBio,
          extractedSkills: payload.extractedSkills,
          matchedRoles: payload.matchedRoles,
        }),
      });
      const saved = (await saveResponse.json()) as SavedAnalysisResponse;

      if (!saveResponse.ok || !saved.analysisId) {
        throw new Error(saved.error ?? "Experience analysis could not be saved.");
      }

      setExtractedSkills(payload.extractedSkills);
      setSkillEvidence(payload.skillEvidence);
      setContextualCompetencies(payload.contextualCompetencies ?? []);
      setMatchedRoles(payload.matchedRoles);
      setAnalysisId(saved.analysisId);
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

  async function handleResumeUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (file.size > RESUME_LIMITS.maxBytes) {
      setErrorMessage("Resume PDFs must be 5 MB or smaller.");
      return;
    }

    setIsExtractingResume(true);
    setErrorMessage(null);
    setResumeFileName(null);
    setResumePageCount(null);

    try {
      const canAnalyze = await verifyAnalysisAccess();
      if (!canAnalyze) return;

      const formData = new FormData();
      formData.append("resume", file);

      const response = await fetchWithTimeout(
        "/api/resume/extract",
        {
          method: "POST",
          body: formData,
        },
        30_000,
        "Resume processing took too long. Export it as a text-based PDF and retry.",
      );
      const payload = (await response.json()) as ResumeExtractResponse;

      if (!response.ok || !payload.text) {
        throw new Error(payload.error ?? "Resume text extraction failed.");
      }

      setUserBio(payload.text);
      setResumeFileName(payload.fileName ?? file.name);
      setResumePageCount(payload.totalPages ?? null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while reading the resume.",
      );
    } finally {
      setIsExtractingResume(false);
    }
  }

  function clearImportedResume() {
    setUserBio("");
    setResumeFileName(null);
    setResumePageCount(null);
    setErrorMessage(null);
  }

  async function loadLearningGuides(roadmapAnalysis: RoadmapAnalysis) {
    const gapSkills = roadmapAnalysis.gapPaths.map((path) => path.gapSkill);

    setLearningGuides([]);
    setLearningResourcesError(null);

    if (gapSkills.length === 0) return;

    setIsLoadingResources(true);

    try {
      const response = await fetch("/api/learning-resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gapSkills }),
      });
      const payload = (await response.json()) as LearningResourcesResponse;

      if (!response.ok || !payload.guides) {
        throw new Error(payload.error ?? "Learning resources could not be loaded.");
      }

      setLearningGuides(payload.guides);
    } catch (error) {
      setLearningResourcesError(
        error instanceof Error
          ? error.message
          : "Learning resources could not be loaded.",
      );
    } finally {
      setIsLoadingResources(false);
    }
  }

  async function handleGenerateRoadmap(role: MatchedRole) {
    setErrorMessage(null);
    setSelectedRole(role);
    setCareerMapId(null);
    setFailedRoadmapRole(null);
    const cacheKey = roadmapCacheKey(userBio, extractedSkills, role);
    const cachedRoadmap = roadmapCache.current.get(cacheKey);

    if (cachedRoadmap) {
      setNodes(cachedRoadmap.nodes);
      setEdges(cachedRoadmap.edges);
      setAnalysis(cachedRoadmap.analysis);
      setCareerMapId(cachedRoadmap.careerMapId ?? null);
      setStep("roadmap");
      void loadLearningGuides(cachedRoadmap.analysis);
      return;
    }

    if (!analysisId) {
      setErrorMessage("Run and save the experience analysis before generating a roadmap.");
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

      const saveResponse = await fetch("/api/roadmaps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysisId,
          selectedRole: role,
          analysis: payload.analysis,
        }),
      });
      const saved = (await saveResponse.json()) as SavedRoadmapResponse;

      if (!saveResponse.ok || !saved.careerMapId) {
        throw new Error(saved.error ?? "Roadmap was generated but could not be saved.");
      }

      const savedPayload: GenerateResponse = {
        ...payload,
        selectedRole: saved.selectedRole ?? payload.selectedRole,
        analysis: saved.analysis ?? payload.analysis,
        nodes: saved.nodes ?? payload.nodes,
        edges: saved.edges ?? payload.edges,
        careerMapId: saved.careerMapId,
      };

      setNodes(savedPayload.nodes);
      setEdges(savedPayload.edges);
      setAnalysis(savedPayload.analysis);
      setCareerMapId(savedPayload.careerMapId ?? null);
      roadmapCache.current.set(cacheKey, savedPayload);
      setFailedRoadmapRole(null);
      setStep("roadmap");
      void loadLearningGuides(savedPayload.analysis);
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
  const contextualSkillKeys = new Set(
    contextualCompetencies.map(({ competency }) => competency.toLowerCase()),
  );
  const explicitSkillEvidence = skillEvidence.filter(
    ({ skill }) => !contextualSkillKeys.has(skill.toLowerCase()),
  );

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
              <input
                ref={resumeInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleResumeUpload}
                className="sr-only"
                aria-label="Upload a PDF resume"
              />

              <div className="mb-5 rounded-xl border border-dashed border-stone-700 bg-[#292524]/70 p-4 text-left">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-amber-700/40 bg-amber-700/10 text-amber-500">
                      <FileUp className="size-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#F5F5F0]">
                        Import a PDF resume
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        Text-based PDF, up to 5 MB and 10 pages
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isExtractingResume || isMatching}
                    onClick={() => resumeInputRef.current?.click()}
                    className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-700/60 bg-[#1A1614] px-4 py-2 text-sm font-semibold text-amber-100 transition-colors hover:border-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isExtractingResume ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileUp className="size-4" aria-hidden="true" />
                    )}
                    {isExtractingResume ? "Reading PDF" : "Choose PDF"}
                  </button>
                </div>

                {resumeFileName ? (
                  <div
                    role="status"
                    className="mt-4 flex items-center gap-3 border-t border-stone-800 pt-4"
                  >
                    <FileCheck2
                      className="size-4 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                    <p className="min-w-0 flex-1 truncate text-sm text-stone-300">
                      {resumeFileName}
                      {resumePageCount
                        ? ` - ${resumePageCount} ${resumePageCount === 1 ? "page" : "pages"}`
                        : ""}
                    </p>
                    <button
                      type="button"
                      onClick={clearImportedResume}
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-stone-500 transition-colors hover:bg-stone-800 hover:text-stone-200"
                      aria-label="Remove imported resume"
                      title="Remove imported resume"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="mb-5 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-stone-800" />
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                  Review or paste experience
                </span>
                <span className="h-px flex-1 bg-stone-800" />
              </div>

              <textarea
                value={userBio}
                onChange={(event) => setUserBio(event.target.value)}
                disabled={isExtractingResume}
                className="min-h-[240px] w-full resize-none rounded-xl border border-stone-800 bg-[#292524] p-6 text-left text-base leading-7 text-[#F5F5F0] shadow-inner outline-none transition-colors placeholder:text-stone-500 focus-visible:border-amber-700 focus-visible:ring-1 focus-visible:ring-amber-700"
                placeholder="Paste your current work experience or CV summary..."
                aria-label="Paste your current work experience or CV summary"
              />
              <button
                type="submit"
                disabled={isMatching || isExtractingResume}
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
                Experience Translation
              </h2>
              <p className="mt-2 text-sm leading-6 text-stone-400">
                Pivotr separates what you explicitly demonstrated from the
                cross-industry foundations that experience represents.
              </p>

              <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-stone-500">
                Grounded Experience
              </h3>
              <div className="mt-3 flex flex-col gap-3">
                {explicitSkillEvidence.map(({ skill, evidence }) => (
                  <div
                    key={skill}
                    className="border-l-2 border-amber-700/60 pl-3"
                  >
                    <p className="text-sm font-semibold text-amber-100">
                      {skill}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-stone-500">
                      &ldquo;{evidence}&rdquo;
                    </p>
                  </div>
                ))}
              </div>

              <h3 className="mt-7 text-xs font-semibold uppercase tracking-wide text-amber-600">
                Translated Foundations
              </h3>
              {contextualCompetencies.length > 0 ? (
                <div className="mt-3 flex flex-col gap-3">
                  {contextualCompetencies.map((competency) => (
                    <div
                      key={competency.competencyId}
                      className="rounded-lg border border-amber-700/30 bg-amber-700/5 p-3"
                    >
                      <p className="text-sm font-semibold text-amber-100">
                        {competency.competency}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-stone-500">
                        From &ldquo;{competency.evidence}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs leading-5 text-stone-500">
                  No cross-industry competency was inferred without sufficient
                  evidence.
                </p>
              )}
            </aside>

            <section className="rounded-xl border border-stone-800/80 bg-[#292524]/50 p-6">
              <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h2 className="font-serif text-3xl font-bold tracking-tight text-[#F5F5F0]">
                    Evidence-Backed Role Pathways
                  </h2>
                  <p className="mt-2 text-sm text-stone-400">
                    Pivot potential is based on grounded experience and curated
                    career bridges. Current technical coverage remains separate.
                  </p>
                </div>
                <span className="text-xs font-semibold uppercase tracking-wide text-amber-600">
                  Up to 3 validated results
                </span>
              </div>

              {matchedRoles.length > 0 ? (
                <div className="grid gap-4 xl:grid-cols-3">
                  {matchedRoles.map((role, index) => {
                    const coveredKeys = new Set(
                      role.coveredRequirements.map(({ requiredSkill }) =>
                        requiredSkill.toLowerCase(),
                      ),
                    );
                    const transferableKeys = new Set(
                      role.evidenceMappings.map(({ requiredSkill }) =>
                        requiredSkill.toLowerCase(),
                      ),
                    );

                    return (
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
                          {role.role_family ?? role.industry_sector ?? "Local tech role"}
                        </p>
                        {role.source_count ? (
                          <p className="mt-1 text-xs text-stone-600">
                            Grounded in {role.source_count} verified local {role.source_count === 1 ? "posting" : "postings"}
                          </p>
                        ) : null}
                      </div>
                      <span className="rounded-lg border border-amber-700/40 bg-amber-700/10 px-2.5 py-1 text-xs font-bold text-amber-500">
                        {fitTierLabel(role)}
                      </span>
                    </div>

                    <div className="mb-5 flex flex-wrap gap-2">
                      {role.required_skills.slice(0, 5).map((skill) => (
                        <span
                          key={skill}
                          className={`rounded border px-2 py-1 text-xs ${
                            coveredKeys.has(skill.toLowerCase())
                              ? "border-emerald-800/70 bg-emerald-950/30 text-emerald-200"
                              : transferableKeys.has(skill.toLowerCase())
                                ? "border-amber-700/50 bg-amber-700/10 text-amber-100"
                                : "border-stone-800 bg-[#292524] text-stone-400"
                          }`}
                        >
                          {coveredKeys.has(skill.toLowerCase())
                            ? `Covered: ${skill}`
                            : `Missing: ${skill}`}
                        </span>
                      ))}
                    </div>

                    <div className="mb-5 space-y-3 text-xs leading-5 text-stone-400">
                      <p>{role.fitExplanation}</p>
                      <div className="grid grid-cols-2 gap-2 border-y border-stone-800 py-3">
                        <p>
                          <span className="block font-semibold text-stone-200">
                            {role.coveredRequirementCount}/{role.totalRequirementCount}
                          </span>
                          Current coverage
                        </p>
                        <p>
                          <span className="block font-semibold text-amber-200">
                            {role.transitionFoundationCount}
                          </span>
                          Relevant experience foundations
                        </p>
                      </div>
                      {role.transitionFoundations.length > 0 ? (
                        <div>
                          <p className="mb-1 font-semibold text-stone-300">
                            Transferable Foundations for This Pathway
                          </p>
                          {role.transitionFoundations.slice(0, 3).map((foundation) => (
                            <div key={foundation.competencyId} className="mt-2">
                              <p className="font-semibold text-amber-100">
                                {foundation.competency}
                              </p>
                              <p className="text-stone-500">
                                {foundation.reasoning}
                              </p>
                            </div>
                          ))}
                          {role.transitionFoundations.length > 3 ? (
                            <p className="mt-2 font-semibold text-amber-500">
                              +{role.transitionFoundations.length - 3} more relevant
                              {role.transitionFoundations.length - 3 === 1
                                ? " foundation"
                                : " foundations"}
                            </p>
                          ) : null}
                        </div>
                      ) : role.evidenceMappings.length > 0 ? (
                        <div>
                          <p className="mb-1 font-semibold text-stone-300">
                            Transferable Foundations for This Pathway
                          </p>
                          {role.evidenceMappings.map((mapping) => (
                            <div key={mapping.requiredSkill} className="mt-2">
                              <p className="font-semibold text-amber-100">
                                {mapping.userSkill}
                              </p>
                              <p className="text-stone-500">
                                Relevant foundation for {mapping.requiredSkill}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => void handleGenerateRoadmap(role)}
                      className="mt-auto inline-flex items-center justify-center rounded-lg bg-amber-700 px-4 py-3 text-sm font-semibold text-[#F5F5F0] transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isGenerating && selectedRole?.job_title === role.job_title
                        ? "Generating Roadmap"
                        : "View 80/20 Roadmap"}
                    </button>
                  </article>
                    );
                  })}
                </div>
              ) : (
                <div className="flex min-h-80 flex-col items-center justify-center border-y border-stone-800 px-6 text-center">
                  <SearchX className="size-8 text-stone-500" aria-hidden="true" />
                  <h3 className="mt-4 text-lg font-semibold text-stone-200">
                    No responsible pivot pathway found
                  </h3>
                  <p className="mt-2 max-w-lg text-sm leading-6 text-stone-500">
                    Pivotr could not translate the supplied evidence into a
                    defensible pathway in the current role catalogue. Add concrete
                    responsibilities, decisions, improvements, records, customers,
                    or quality work rather than adding technology keywords.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep("input")}
                    className="mt-5 inline-flex items-center gap-2 rounded-lg border border-stone-700 px-4 py-2 text-sm font-semibold text-stone-200 hover:border-amber-700"
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Add more experience detail
                  </button>
                </div>
              )}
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
                <div className="flex flex-wrap items-center gap-3">
                  {careerMapId ? (
                    <Link
                      href={`/roadmaps/${careerMapId}`}
                      className="rounded-lg border border-stone-700 px-3 py-2 text-sm font-semibold text-stone-200 hover:border-amber-700"
                    >
                      Open Saved Roadmap
                    </Link>
                  ) : null}
                  <span className="inline-flex w-max items-center gap-2 rounded-lg border border-amber-700/40 bg-amber-700/10 px-3 py-2 text-sm font-bold text-amber-500">
                    <Compass className="size-4" aria-hidden="true" />
                    {fitTierLabel(selectedRole)}
                  </span>
                </div>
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
                        Relevant Experience Foundations
                      </h3>
                      <p className="mb-3 text-xs leading-5 text-stone-500">
                        These grounded competencies explain the pathway. They do
                        not count as technical requirements already covered.
                      </p>
                      {selectedRole && selectedRole.transitionFoundations.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {selectedRole.transitionFoundations.map((foundation) => (
                            <span
                              key={foundation.competencyId}
                              title={foundation.reasoning}
                              className="rounded-full border border-amber-700/50 bg-amber-700/10 px-3 py-1 text-xs font-medium text-amber-100"
                            >
                              {foundation.competency}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs leading-5 text-stone-500">
                          No role-level transferable foundation was saved for this
                          pathway.
                        </p>
                      )}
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
                        Foundations Connected to Skill Gaps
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

            <LearningGuidePanel
              guides={learningGuides}
              isLoading={isLoadingResources}
              error={learningResourcesError}
            />
          </section>
        ) : null}
      </main>
    </div>
  );
}
