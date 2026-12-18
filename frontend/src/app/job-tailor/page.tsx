import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

const ANALYSIS_CHECKS = [
  { label: "Mandatory vs. preferred skills", detail: "Extracted from pasted text, URL, or uploaded job file" },
  { label: "Evidence-backed bullet tailoring", detail: "Reordered and tightened strictly from verified profile facts" },
  { label: "Missing requirements flagged", detail: "Shown as gaps for you to supply rather than filled in" },
  { label: "ATS compatibility breakdown", detail: "Keyword coverage, section structure, and formatting checks with citations" },
] as const;

export default function JobTailorPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Job Tailor"
        description="Analyze a job description against your Master Profile, review missing requirements, and export an ATS-safe resume draft."
        action={
          <button
            type="button"
            disabled
            title="Available in Phase 2"
            className="inline-flex h-9 items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white opacity-55 cursor-not-allowed"
          >
            Analyze job description
          </button>
        }
      />

      <section
        aria-labelledby="tailor-scope-heading"
        className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]"
      >
        <div className="px-6 py-2">
          <EmptyState
            title="No job description loaded"
            description="Complete your Master Profile first, then paste a job description, link a posting URL, or upload a file. Every score and rewrite will cite the matching profile line."
          />
        </div>

        <div className="border-t border-[var(--color-border)] px-6 py-5">
          <h2
            id="tailor-scope-heading"
            className="font-heading text-[14px] leading-[20px] font-semibold text-[var(--color-ink)]"
          >
            What each analysis checks
          </h2>
          <ul className="mt-4 divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
            {ANALYSIS_CHECKS.map((item) => (
              <li
                key={item.label}
                className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
              >
                <span className="text-[13px] font-medium text-[var(--color-ink-secondary)]">
                  {item.label}
                </span>
                <span className="text-[13px] text-[var(--color-muted)]">{item.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
