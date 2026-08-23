import {
  BookOpen,
  ExternalLink,
  FileText,
  Hammer,
  Loader2,
} from "lucide-react";
import type {
  LearningGuide,
  LearningResource,
  LearningResourceType,
} from "@/lib/learning";

type LearningGuidePanelProps = {
  guides: LearningGuide[];
  isLoading?: boolean;
  error?: string | null;
};

function resourceTypeLabel(type: LearningResourceType) {
  if (type === "documentation") return "Reference";
  if (type === "project") return "Practice";
  if (type === "tutorial") return "Tutorial";
  return "Course";
}

function ResourceIcon({ resource }: { resource: LearningResource }) {
  if (resource.resourceType === "documentation") {
    return <FileText className="size-4" aria-hidden="true" />;
  }

  if (resource.resourceType === "project") {
    return <Hammer className="size-4" aria-hidden="true" />;
  }

  return <BookOpen className="size-4" aria-hidden="true" />;
}

export default function LearningGuidePanel({
  guides,
  isLoading = false,
  error = null,
}: LearningGuidePanelProps) {
  return (
    <section className="border-y border-stone-800 py-7" aria-labelledby="learning-guide-heading">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">
            Phase 3 Learning Guide
          </p>
          <h2
            id="learning-guide-heading"
            className="mt-2 font-serif text-2xl font-bold text-[#F5F5F0]"
          >
            Verified Resources for Each Gap
          </h2>
        </div>
        <p className="max-w-lg text-xs leading-5 text-stone-500">
          Selected deterministically from Pivotr&apos;s versioned and curated
          learning catalogue.
        </p>
      </div>

      {isLoading ? (
        <div className="mt-6 flex min-h-32 items-center justify-center gap-3 text-sm text-stone-400">
          <Loader2 className="size-5 animate-spin text-amber-600" aria-hidden="true" />
          Loading verified learning resources
        </div>
      ) : error ? (
        <p className="mt-6 border-l-2 border-amber-700 pl-4 text-sm leading-6 text-stone-400">
          {error}
        </p>
      ) : guides.length > 0 ? (
        <div className="mt-6 grid gap-x-8 gap-y-7 lg:grid-cols-2">
          {guides.map((guide) => (
            <section key={guide.gapSkill} className="min-w-0">
              <div className="flex items-center justify-between gap-3 border-b border-stone-800 pb-3">
                <h3 className="text-sm font-semibold text-amber-100">
                  {guide.gapSkill}
                </h3>
                <span className="text-xs text-stone-600">
                  {guide.resources.length} verified
                </span>
              </div>

              {guide.resources.length > 0 ? (
                <div className="divide-y divide-stone-800">
                  {guide.resources.map((resource) => (
                    <a
                      key={resource.url}
                      href={resource.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-start gap-3 py-4"
                    >
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded border border-stone-700 bg-[#292524] text-amber-600">
                        <ResourceIcon resource={resource} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-3">
                          <span className="text-sm font-semibold text-stone-200 group-hover:text-amber-100">
                            {resource.title}
                          </span>
                          <ExternalLink
                            className="mt-0.5 size-4 shrink-0 text-stone-600 group-hover:text-amber-600"
                            aria-hidden="true"
                          />
                        </span>
                        <span className="mt-1 block text-xs text-stone-500">
                          {resource.provider} / {resourceTypeLabel(resource.resourceType)} / {resource.level} / {resource.costType}
                        </span>
                        <span className="mt-2 block text-xs leading-5 text-stone-400">
                          {resource.description}
                        </span>
                      </span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-xs leading-5 text-stone-500">
                  No verified learning resource is currently available for this
                  skill.
                </p>
              )}
            </section>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-sm text-stone-500">
          This roadmap has no missing skills that require learning resources.
        </p>
      )}
    </section>
  );
}
