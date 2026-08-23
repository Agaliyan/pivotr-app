import type { Edge, Node } from "@xyflow/react";
import { ArrowLeft, CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import GlobalHeader from "@/app/components/GlobalHeader";
import FlowCanvas from "@/components/FlowCanvas";
import LearningGuidePanel from "@/components/LearningGuidePanel";
import type { RoadmapAnalysis } from "@/lib/adapter";
import { requireConsent } from "@/lib/auth";
import {
  rankLearningResources,
  sanitizeGapSkills,
  type LearningResourceRow,
} from "@/lib/learning";
import {
  isRoadmapAnalysis,
  roleFitLabel,
  sanitizeMatchedRole,
  type CareerMapRow,
} from "@/lib/persistence";
import { createClient } from "@/lib/supabase/server";

type SavedStep = {
  id: string;
  gap_skill: string;
  milestone_title: string;
  status: string;
  sort_order: number;
};

function isNodeArray(value: unknown): value is Node[] {
  return Array.isArray(value);
}

function isEdgeArray(value: unknown): value is Edge[] {
  return Array.isArray(value);
}

export default async function SavedRoadmapPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireConsent();
  const supabase = await createClient();
  const [mapResult, stepsResult] = await Promise.all([
    supabase
      .from("career_maps")
      .select(
        "id, analysis_id, selected_role, analysis_snapshot, nodes, edges, prompt_version, created_at",
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("roadmap_steps")
      .select("id, gap_skill, milestone_title, status, sort_order")
      .eq("career_map_id", id)
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true }),
  ]);

  if (mapResult.error || stepsResult.error) {
    throw new Error(
      `Unable to load roadmap: ${mapResult.error?.message ?? stepsResult.error?.message}`,
    );
  }

  if (!mapResult.data) notFound();

  const map = mapResult.data as CareerMapRow;
  const selectedRole = sanitizeMatchedRole(map.selected_role);

  if (
    !selectedRole ||
    !isRoadmapAnalysis(map.analysis_snapshot) ||
    !isNodeArray(map.nodes) ||
    !isEdgeArray(map.edges)
  ) {
    throw new Error("The saved roadmap snapshot is invalid.");
  }

  const analysis = map.analysis_snapshot as RoadmapAnalysis;
  const steps = (stepsResult.data ?? []) as SavedStep[];
  const completed = steps.filter((step) => step.status === "completed").length;
  const gapSkills = sanitizeGapSkills(steps.map((step) => step.gap_skill));
  const resourcesResult = gapSkills.length
    ? await supabase
        .from("learning_resources")
        .select(
          "id, skill_key, title, provider, url, resource_type, level, is_active",
        )
        .eq("is_active", true)
        .in("skill_key", gapSkills)
    : { data: [], error: null };
  const learningGuides = resourcesResult.error
    ? []
    : rankLearningResources(
        gapSkills,
        (resourcesResult.data ?? []) as LearningResourceRow[],
      );

  return (
    <div className="min-h-screen bg-[#1A1614] text-stone-100">
      <GlobalHeader />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-col justify-between gap-4 border-b border-stone-800 pb-6 sm:flex-row sm:items-end">
          <div>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 text-sm text-stone-400 hover:text-stone-200"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Dashboard
            </Link>
            <p className="mt-5 text-xs font-semibold uppercase text-amber-600">
              Saved 80/20 roadmap
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold">
              {selectedRole.job_title}
            </h1>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-sm font-bold text-amber-500">
              {roleFitLabel(selectedRole)}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              {completed} of {steps.length} milestones completed
            </p>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="h-[650px] rounded-lg border border-stone-800 bg-[#292524]/40 p-4">
            <FlowCanvas nodes={map.nodes} edges={map.edges} />
          </div>
          <aside className="rounded-lg border border-stone-800 bg-[#292524]/60 p-6">
            <h2 className="font-serif text-2xl font-bold">Roadmap Summary</h2>
            <section className="mt-6">
              <h3 className="text-sm font-semibold text-stone-200">
                Relevant Experience Foundations
              </h3>
              <p className="mt-2 text-xs leading-5 text-stone-500">
                These explain why the pathway is relevant and do not represent
                technical requirements already covered.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {selectedRole.transitionFoundations.length > 0 ? (
                  selectedRole.transitionFoundations.map((foundation) => (
                    <span
                      key={foundation.competencyId}
                      title={foundation.reasoning}
                      className="rounded-full border border-amber-700/50 bg-amber-700/10 px-3 py-1 text-xs text-amber-100"
                    >
                      {foundation.competency}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-stone-500">
                    No role-level foundation snapshot was saved.
                  </span>
                )}
              </div>
            </section>
            <section className="mt-6">
              <h3 className="text-sm font-semibold text-stone-200">
                Covered Requirements
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {analysis.coveredSkills.length > 0 ? (
                  analysis.coveredSkills.map((skill) => (
                    <span
                      key={skill.requiredSkill}
                      className="rounded border border-stone-700 bg-[#1A1614] px-2 py-1 text-xs text-stone-300"
                    >
                      {skill.requiredSkill}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-stone-500">
                    No exact role requirements covered.
                  </span>
                )}
              </div>
            </section>
            <section className="mt-6">
              <h3 className="text-sm font-semibold text-stone-200">
                Learning Milestones
              </h3>
              <div className="mt-3 flex flex-col gap-3">
                {steps.map((step) => (
                  <div
                    key={step.id}
                    className="flex items-start gap-3 rounded-lg border border-stone-800 bg-[#1A1614] p-3"
                  >
                    {step.status === "completed" ? (
                      <CheckCircle2
                        className="mt-0.5 size-4 shrink-0 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="mt-0.5 size-4 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-amber-100">
                        {step.gap_skill}
                      </p>
                      <p className="mt-1 text-sm text-stone-300">
                        {step.milestone_title}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </section>

        <LearningGuidePanel
          guides={learningGuides}
          error={
            resourcesResult.error
              ? "Verified learning resources are temporarily unavailable. The saved roadmap remains accessible."
              : null
          }
        />
      </main>
    </div>
  );
}
