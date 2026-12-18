import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

const PROFILE_SECTIONS = [
  { name: "Personal details", status: "Not added" },
  { name: "Education", status: "0 entries" },
  { name: "Experience", status: "0 entries" },
  { name: "Projects", status: "0 entries" },
  { name: "Skills", status: "0 entries" },
  { name: "Certifications", status: "0 entries" },
  { name: "Achievements", status: "0 entries" },
  { name: "Career preferences", status: "Not set" },
] as const;

export default function ProfilePage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Profile"
        description="Your verified Master Career Profile. Every tailored resume and interview answer draws strictly from facts approved here."
        action={
          <button
            type="button"
            disabled
            title="Available in Phase 2"
            className="inline-flex h-9 items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white opacity-55 cursor-not-allowed"
          >
            Upload resume
          </button>
        }
      />

      <section
        aria-labelledby="master-profile-heading"
        className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]"
      >
        <div className="px-6 py-2">
          <EmptyState
            title="No career record saved yet"
            description="Upload a PDF or DOCX resume to extract structured sections for review, or add entries manually. Uncertain fields will be flagged for your approval before saving."
            action={
              <button
                type="button"
                disabled
                title="Available in Phase 2"
                className="inline-flex h-9 items-center rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-ink-secondary)] opacity-60 cursor-not-allowed"
              >
                Add section entry
              </button>
            }
          />
        </div>

        <div className="border-t border-[var(--color-border)] px-6 py-5">
          <h2
            id="master-profile-heading"
            className="font-heading text-[14px] leading-[20px] font-semibold text-[var(--color-ink)]"
          >
            Profile sections
          </h2>
          <p className="mt-1 text-[13px] leading-[20px] text-[var(--color-muted)]">
            AI rewriting cannot invent employers, titles, degrees, skills, or metrics outside these records.
          </p>

          <dl className="mt-4 divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
            {PROFILE_SECTIONS.map((section) => (
              <div
                key={section.name}
                className="flex items-center justify-between py-2.5 text-[13px] leading-[20px]"
              >
                <dt className="text-[var(--color-ink-secondary)]">{section.name}</dt>
                <dd className="font-mono-data text-[12px] text-[var(--color-muted)]">
                  {section.status}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  );
}
