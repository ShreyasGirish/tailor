import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

const PREP_MODES = [
  { mode: "Technical", detail: "Role-specific architecture, coding, and domain questions tied to your projects" },
  { mode: "Behavioral", detail: "Structured prompts mapped to your recorded experience and achievements" },
  { mode: "Mock interview", detail: "Interactive Q&A with evaluation criteria, answer structure, and feedback" },
] as const;

export default function InterviewPrepPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Interview Prep"
        description="Practice technical, behavioral, and mock interview rounds grounded in your real experience and the target job description."
        action={
          <button type="button" disabled title="Coming in Phase 4" className="btn-primary h-9 px-4 text-[13px]">
            Start session
          </button>
        }
      />

      <section aria-labelledby="prep-modes-heading" className="sheet-dossier">
        <div className="px-6 py-2">
          <EmptyState
            title="No interview sessions yet"
            description="Select an analyzed job to generate questions with difficulty levels, grading criteria, and example answers written strictly from your verified profile."
          />
        </div>

        <div className="border-t border-[var(--color-border)] px-6 py-5">
          <h2
            id="prep-modes-heading"
            className="font-heading text-[16px] leading-[22px] font-semibold text-[var(--color-ink)]"
          >
            Practice modes
          </h2>
          <dl className="mt-4 divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
            {PREP_MODES.map((entry) => (
              <div
                key={entry.mode}
                className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
              >
                <dt className="text-[13px] font-semibold text-[var(--color-ink)]">
                  {entry.mode}
                </dt>
                <dd className="text-[13px] text-[var(--color-muted)]">{entry.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  );
}
