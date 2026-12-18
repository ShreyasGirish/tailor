import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

export default function ApplicationsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Applications"
        description="Track every submitted role, linked resume version, interview round, note, and follow-up date."
        action={
          <button
            type="button"
            disabled
            title="Available in Phase 2"
            className="inline-flex h-9 items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white opacity-55 cursor-not-allowed"
          >
            Add application
          </button>
        }
      />

      <section
        aria-label="Application records"
        className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]"
      >
        <div className="overflow-x-auto border-b border-[var(--color-border)]">
          <table className="w-full text-left text-[13px] leading-[20px]">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[12px] font-medium text-[var(--color-muted)]">
                <th scope="col" className="px-6 py-3 font-medium">Company</th>
                <th scope="col" className="px-4 py-3 font-medium">Role</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3 font-medium">Resume version</th>
                <th scope="col" className="px-6 py-3 text-right font-medium">Follow-up</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={5} className="px-6">
                  <EmptyState
                    title="No applications tracked"
                    description="Records move across Saved, Applied, Assessment, Interview, Offer, Rejected, and Withdrawn once you save a role from Job Tailor or add it directly."
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
