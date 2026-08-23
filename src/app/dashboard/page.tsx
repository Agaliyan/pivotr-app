import Link from "next/link";
import { ArrowRight, FileText, Map, Plus, Trash2 } from "lucide-react";
import GlobalHeader from "@/app/components/GlobalHeader";
import {
  deleteAnalysisAction,
  deleteCareerMapAction,
} from "@/app/auth/actions";
import { requireConsent } from "@/lib/auth";
import {
  roleFitLabel,
  sanitizeMatchedRole,
  sanitizeMatchedRoles,
  sanitizeStringArray,
} from "@/lib/persistence";
import { createClient } from "@/lib/supabase/server";

type DashboardMap = {
  id: string;
  analysis_id: string;
  selected_role: unknown;
  created_at: string;
};

type DashboardAnalysis = {
  id: string;
  extracted_skills: unknown;
  matched_roles: unknown;
  created_at: string;
};

type DashboardStep = {
  career_map_id: string;
  status: string;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-LK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
export default async function DashboardPage() {
  const { user, profile } = await requireConsent();
  const supabase = await createClient();
  const [mapsResult, analysesResult, stepsResult] = await Promise.all([
    supabase
      .from("career_maps")
      .select("id, analysis_id, selected_role, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("career_analyses")
      .select("id, extracted_skills, matched_roles, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("roadmap_steps")
      .select("career_map_id, status")
      .eq("user_id", user.id),
  ]);

  const loadError = mapsResult.error ?? analysesResult.error ?? stepsResult.error;

  if (loadError) {
    throw new Error(`Unable to load dashboard: ${loadError.message}`);
  }

  const maps = (mapsResult.data ?? []) as DashboardMap[];
  const analyses = (analysesResult.data ?? []) as DashboardAnalysis[];
  const steps = (stepsResult.data ?? []) as DashboardStep[];
  const mappedAnalysisIds = new Set(maps.map((map) => map.analysis_id));
  const unconvertedAnalyses = analyses.filter(
    (analysis) => !mappedAnalysisIds.has(analysis.id),
  );

  return (
    <div className="min-h-screen bg-[#1A1614] text-stone-100">
      <GlobalHeader />
      <main className="mx-auto w-full max-w-7xl px-6 py-10">
        <header className="flex flex-col justify-between gap-5 border-b border-stone-800 pb-8 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase text-amber-600">
              Career workspace
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold">
              {profile.display_name
                ? `${profile.display_name}'s dashboard`
                : "Your dashboard"}
            </h1>
            <p className="mt-2 text-sm text-stone-400">
              Continue saved roadmaps or start another role analysis.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-amber-700 px-5 text-sm font-semibold hover:bg-amber-800"
          >
            <Plus className="size-4" aria-hidden="true" />
            New Analysis
          </Link>
        </header>

        <section className="grid gap-4 border-b border-stone-800 py-6 sm:grid-cols-3">
          <div>
            <p className="text-3xl font-bold text-[#F5F5F0]">{maps.length}</p>
            <p className="mt-1 text-sm text-stone-500">Saved roadmaps</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-[#F5F5F0]">
              {analyses.length}
            </p>
            <p className="mt-1 text-sm text-stone-500">Career analyses</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-[#F5F5F0]">
              {steps.filter((step) => step.status === "completed").length}
            </p>
            <p className="mt-1 text-sm text-stone-500">Milestones completed</p>
          </div>
        </section>

        <section className="py-8">
          <div className="flex items-center gap-3">
            <Map className="size-5 text-amber-600" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-bold">Saved Roadmaps</h2>
          </div>

          {maps.length > 0 ? (
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {maps.map((map) => {
                const role = sanitizeMatchedRole(map.selected_role);
                const mapSteps = steps.filter(
                  (step) => step.career_map_id === map.id,
                );
                const completed = mapSteps.filter(
                  (step) => step.status === "completed",
                ).length;

                return (
                  <article
                    key={map.id}
                    className="rounded-lg border border-stone-800 bg-[#292524]/60 p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-lg font-semibold">
                          {role?.job_title ?? "Saved career roadmap"}
                        </h3>
                        <p className="mt-1 text-xs text-stone-500">
                          Saved {formatDate(map.created_at)}
                        </p>
                      </div>
                      {role ? (
                        <span className="rounded-lg bg-amber-700/10 px-2.5 py-1 text-xs font-bold text-amber-500">
                          {roleFitLabel(role)}
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-5 text-sm text-stone-400">
                      {completed} of {mapSteps.length} milestones completed
                    </p>
                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-stone-800 pt-4">
                      <Link
                        href={`/roadmaps/${map.id}`}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-amber-500 hover:text-amber-400"
                      >
                        Open roadmap
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                      <form action={deleteCareerMapAction}>
                        <input type="hidden" name="mapId" value={map.id} />
                        <button
                          type="submit"
                          title="Delete roadmap"
                          className="inline-flex size-9 items-center justify-center rounded-lg border border-stone-700 text-stone-400 hover:border-red-900 hover:text-red-300"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                          <span className="sr-only">Delete roadmap</span>
                        </button>
                      </form>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-lg border border-dashed border-stone-700 px-6 py-12 text-center">
              <p className="text-stone-300">No roadmaps saved yet.</p>
              <Link
                href="/"
                className="mt-3 inline-block text-sm font-semibold text-amber-500"
              >
                Analyze your experience
              </Link>
            </div>
          )}
        </section>

        {unconvertedAnalyses.length > 0 ? (
          <section className="border-t border-stone-800 py-8">
            <div className="flex items-center gap-3">
              <FileText className="size-5 text-stone-400" aria-hidden="true" />
              <h2 className="font-serif text-2xl font-bold">
                Analyses Without a Roadmap
              </h2>
            </div>
            <div className="mt-5 divide-y divide-stone-800 border-y border-stone-800">
              {unconvertedAnalyses.map((analysis) => {
                const skills = sanitizeStringArray(analysis.extracted_skills);
                const roles = sanitizeMatchedRoles(analysis.matched_roles);

                return (
                  <article
                    key={analysis.id}
                    className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-stone-200">
                        {roles.length > 0
                          ? roles.map((role) => role.job_title).join(", ")
                          : "No reliably adjacent role found"}
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        {skills.length} extracted skills · {formatDate(analysis.created_at)}
                      </p>
                    </div>
                    <form action={deleteAnalysisAction}>
                      <input
                        type="hidden"
                        name="analysisId"
                        value={analysis.id}
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 text-sm text-stone-500 hover:text-red-300"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                        Delete analysis
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
