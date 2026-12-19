import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

export default function ApplicationsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Applications"
        description="Track every submitted role, linked resume version, interview round, note, and follow-up date."
        action={
          <button type="button" disabled title="Coming in Phase 4" className="btn-primary h-9 px-4 text-[13px]">
            Add application
          </button>
        }
      />

      <section aria-label="Application records" className="sheet-dossier overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] leading-[20px]">
            <thead>
              <tr className="border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] font-mono-data text-[11px] font-medium text-[var(--color-ink)]">
                <th scope="col" className="px-6 py-3">Company</th>
                <th scope="col" className="px-4 py-3">Role</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Resume version</th>
                <th scope="col" className="px-6 py-3 text-right">Follow-up</th>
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
