"use client";

import { Plus, Trash, X } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/EmptyState";
import { InlineError } from "@/components/ui/InlineError";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  createApplication,
  deleteApplication,
  fetchApplications,
  updateApplication,
} from "@/lib/api";
import { getCached, setCached } from "@/lib/cache";
import { createClient } from "@/lib/supabase/client";
import {
  APPLICATION_STATUSES,
  type ApplicationRecord,
  type ApplicationStatus,
  type InterviewRoundItem,
} from "@/lib/types";

export function ApplicationsWorkspace() {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "All">("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState<ApplicationRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add form
  const [newCompany, setNewCompany] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newStatus, setNewStatus] = useState<ApplicationStatus>("Saved");
  const [newAppliedDate, setNewAppliedDate] = useState("");
  const [newFollowUp, setNewFollowUp] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadList = useCallback(
    async (token: string, status: ApplicationStatus | "All", q: string) => {
      const list = await fetchApplications(token, { status, q });
      setApps(list);
      if (status === "All" && !q.trim()) {
        setCached("applications:all", list);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    async function init() {
      const cached = getCached<ApplicationRecord[]>("applications:all");
      if (cached) {
        setApps(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          router.replace("/login?next=/applications");
          return;
        }
        if (!active) return;
        setAccessToken(session.access_token);
        await loadList(session.access_token, "All", "");
      } catch (err) {
        if (active && !cached) {
          setError(err instanceof Error ? err.message : "Could not load applications.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [router, loadList]);

  async function applyFilters(nextStatus: ApplicationStatus | "All", nextQuery: string) {
    setStatusFilter(nextStatus);
    setSearchQuery(nextQuery);
    if (!accessToken) return;
    try {
      await loadList(accessToken, nextStatus, nextQuery);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not filter applications.");
    }
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createApplication(accessToken, {
        company: newCompany.trim(),
        job_title: newTitle.trim(),
        status: newStatus,
        applied_date: newAppliedDate || null,
        follow_up_date: newFollowUp || null,
        notes: newNotes.trim() || null,
      });
      setApps((prev) => [created, ...prev]);
      setShowAdd(false);
      setNewCompany("");
      setNewTitle("");
      setNewStatus("Saved");
      setNewAppliedDate("");
      setNewFollowUp("");
      setNewNotes("");
      setNotice("Application added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add application.");
    } finally {
      setSaving(false);
    }
  }

  async function handleInlineStatus(appId: string, status: ApplicationStatus) {
    if (!accessToken) return;
    setError(null);
    try {
      const updated = await updateApplication(accessToken, appId, { status });
      setApps((prev) => prev.map((item) => (item.id === appId ? updated : item)));
      if (selected?.id === appId) setSelected(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    }
  }

  async function handleSaveDrawer(
    appId: string,
    payload: {
      applied_date: string | null;
      follow_up_date: string | null;
      notes: string | null;
      interview_rounds: InterviewRoundItem[];
    }
  ) {
    if (!accessToken) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateApplication(accessToken, appId, payload);
      setApps((prev) => prev.map((item) => (item.id === appId ? updated : item)));
      setSelected(updated);
      setNotice("Application details saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(appId: string) {
    if (!accessToken) return;
    setError(null);
    try {
      await deleteApplication(accessToken, appId);
      setApps((prev) => prev.filter((item) => item.id !== appId));
      if (selected?.id === appId) setSelected(null);
      setNotice("Application removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete application.");
    }
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applications"
        description="Track every submitted role, linked tailored resume, interview rounds, notes, and follow-up dates."
        action={
          <button
            type="button"
            onClick={() => setShowAdd((prev) => !prev)}
            className="btn-primary h-9 px-4 text-[13px]"
          >
            <Plus size={14} weight="bold" aria-hidden="true" />
            Add application
          </button>
        }
      />

      {error ? <InlineError message={error} /> : null}
      {notice ? (
        <p className="rounded-[4px] border-[1.5px] border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--color-ok)]">
          {notice}
        </p>
      ) : null}

      {showAdd ? (
        <form onSubmit={(e) => void handleAdd(e)} className="panel-dossier p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-[18px] font-semibold text-[var(--color-ink)]">
              New application
            </h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="btn-secondary h-7 w-7"
              aria-label="Close form"
            >
              <X size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Company
              </label>
              <input
                required
                className="input-dossier h-9 w-full px-3 text-[13px]"
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Job title
              </label>
              <input
                required
                className="input-dossier h-9 w-full px-3 text-[13px]"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Status
              </label>
              <select
                className="input-dossier h-9 w-full px-2.5 text-[13px]"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as ApplicationStatus)}
              >
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Follow-up date
              </label>
              <input
                type="date"
                className="input-dossier h-9 w-full px-2.5 text-[13px]"
                value={newFollowUp}
                onChange={(e) => setNewFollowUp(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Applied date
              </label>
              <input
                type="date"
                className="input-dossier h-9 w-full px-2.5 text-[13px]"
                value={newAppliedDate}
                onChange={(e) => setNewAppliedDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Notes
              </label>
              <input
                className="input-dossier h-9 w-full px-3 text-[13px]"
                placeholder="Recruiter name, referral, link..."
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary h-9 px-4 text-[13px]">
              {saving ? "Saving" : "Save application"}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary h-9 px-3.5 text-[13px]">
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["All", ...APPLICATION_STATUSES] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => void applyFilters(status, searchQuery)}
                className={`cursor-pointer rounded-[4px] border px-2.5 py-1 font-mono-data text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-surface)]"
                    : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>

        <input
          type="search"
          aria-label="Search applications"
          placeholder="Search company or role..."
          value={searchQuery}
          onChange={(e) => void applyFilters(statusFilter, e.target.value)}
          className="input-dossier h-9 w-full px-3 text-[13px] sm:w-[240px]"
        />
      </div>

      {/* Applications Table */}
      <section aria-label="Application records" className="sheet-dossier overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[13px] leading-[20px]">
            <thead>
              <tr className="border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] font-mono-data text-[11px] font-semibold text-[var(--color-ink)]">
                <th scope="col" className="px-5 py-3">Company</th>
                <th scope="col" className="px-4 py-3">Role</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Resume version</th>
                <th scope="col" className="px-4 py-3">Follow-up</th>
                <th scope="col" className="px-5 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {apps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6">
                    <EmptyState
                      title="No applications tracked"
                      description="Save a tailored role directly from Job Tailor or click Add application to start tracking your search."
                    />
                  </td>
                </tr>
              ) : (
                apps.map((app) => (
                  <tr key={app.id} className="hover:bg-[var(--color-paper)]">
                    <td className="px-5 py-3 font-semibold text-[var(--color-ink)]">{app.company}</td>
                    <td className="px-4 py-3 text-[var(--color-ink-secondary)]">{app.job_title}</td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Status for ${app.company}`}
                        value={app.status}
                        onChange={(e) =>
                          void handleInlineStatus(app.id, e.target.value as ApplicationStatus)
                        }
                        className="rounded-[4px] border border-[var(--color-ink)] bg-[var(--color-surface)] px-2 py-1 font-mono-data text-[11px] font-medium text-[var(--color-ink)]"
                      >
                        {APPLICATION_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[var(--color-muted)]">
                      {app.resume_title || "Not linked"}
                    </td>
                    <td className="px-4 py-3 font-mono-data text-[11px] text-[var(--color-muted)]">
                      {app.follow_up_date || "—"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(app)}
                        className="cursor-pointer font-mono-data text-[11px] font-semibold text-[var(--color-accent)] hover:underline"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Side Drawer for Notes, Follow-up & Interview Rounds */}
      {selected ? (
        <ApplicationDrawer
          key={selected.id}
          application={selected}
          saving={saving}
          onClose={() => setSelected(null)}
          onSave={(payload) => void handleSaveDrawer(selected.id, payload)}
          onDelete={() => void handleDelete(selected.id)}
        />
      ) : null}
    </div>
  );
}

function ApplicationDrawer({
  application,
  saving,
  onClose,
  onSave,
  onDelete,
}: {
  application: ApplicationRecord;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    applied_date: string | null;
    follow_up_date: string | null;
    notes: string | null;
    interview_rounds: InterviewRoundItem[];
  }) => void;
  onDelete: () => void;
}) {
  const [appliedDate, setAppliedDate] = useState(application.applied_date ?? "");
  const [followUpDate, setFollowUpDate] = useState(application.follow_up_date ?? "");
  const [notes, setNotes] = useState(application.notes ?? "");
  const [rounds, setRounds] = useState<InterviewRoundItem[]>(application.interview_rounds ?? []);
  const [roundName, setRoundName] = useState("");
  const [roundOutcome, setRoundOutcome] = useState("Scheduled");

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#1C1917]/35" aria-hidden="true" onClick={onClose} />
      <aside className="relative z-50 flex h-full w-[420px] max-w-[92vw] flex-col border-l-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface)]">
        <div className="flex items-start justify-between gap-3 border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] px-5 py-4">
          <div>
            <h2 className="font-heading text-[20px] font-semibold text-[var(--color-ink)]">
              {application.company}
            </h2>
            <p className="text-[13px] text-[var(--color-muted)]">{application.job_title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details drawer"
            className="btn-secondary h-8 w-8 shrink-0"
          >
            <X size={15} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 text-[13px]">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Applied date
              </label>
              <input
                type="date"
                className="input-dossier h-9 w-full px-2.5 text-[12px]"
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                Follow-up date
              </label>
              <input
                type="date"
                className="input-dossier h-9 w-full px-2.5 text-[12px]"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
          </div>

          {application.resume_title ? (
            <div className="rounded-[4px] border border-[var(--color-border)] bg-[var(--color-paper)] px-3.5 py-2.5">
              <p className="font-mono-data text-[10px] text-[var(--color-muted)]">Linked resume</p>
              <p className="mt-0.5 text-[12px] font-semibold text-[var(--color-ink)]">
                {application.resume_title}
              </p>
            </div>
          ) : null}

          {application.job_description_preview ? (
            <div className="rounded-[4px] border border-[var(--color-border)] bg-[var(--color-paper)] px-3.5 py-2.5">
              <p className="font-mono-data text-[10px] text-[var(--color-muted)]">Job description</p>
              <p className="mt-0.5 text-[12px] text-[var(--color-ink-secondary)]">
                {application.job_description_preview}
              </p>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
              Notes
            </label>
            <textarea
              rows={4}
              className="input-dossier w-full px-3 py-2 text-[13px]"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contacts, salary band, interview prep reminders..."
            />
          </div>

          <div className="space-y-2 border-t border-[var(--color-border)] pt-4">
            <h3 className="text-[12px] font-semibold text-[var(--color-ink)]">
              Interview rounds ({rounds.length})
            </h3>
            {rounds.map((r, i) => (
              <div
                key={i}
                className="flex items-center justify-between border-b border-[var(--color-border)] py-1.5 text-[12px]"
              >
                <span className="font-medium text-[var(--color-ink)]">{r.name}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                    {r.outcome || "Pending"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRounds((prev) => prev.filter((_, idx) => idx !== i))}
                    aria-label="Remove round"
                    className="cursor-pointer text-[var(--color-muted)] hover:text-[var(--color-error)]"
                  >
                    <Trash size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
            <div className="flex gap-2 pt-1">
              <input
                className="input-dossier h-8 flex-1 px-2.5 text-[12px]"
                placeholder="e.g. Technical round 1"
                value={roundName}
                onChange={(e) => setRoundName(e.target.value)}
              />
              <input
                className="input-dossier h-8 w-[100px] px-2 text-[12px]"
                placeholder="Outcome"
                value={roundOutcome}
                onChange={(e) => setRoundOutcome(e.target.value)}
              />
              <button
                type="button"
                onClick={() => {
                  if (!roundName.trim()) return;
                  setRounds((prev) => [
                    ...prev,
                    { name: roundName.trim(), outcome: roundOutcome.trim() || null },
                  ]);
                  setRoundName("");
                }}
                className="btn-secondary h-8 px-2.5 text-[12px]"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t-[1.5px] border-[var(--color-ink)] px-5 py-3.5">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-[var(--color-error)] hover:underline"
          >
            <Trash size={14} aria-hidden="true" />
            Delete
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              onSave({
                applied_date: appliedDate || null,
                follow_up_date: followUpDate || null,
                notes: notes.trim() || null,
                interview_rounds: rounds,
              })
            }
            className="btn-primary h-9 px-4 text-[13px]"
          >
            {saving ? "Saving" : "Save details"}
          </button>
        </div>
      </aside>
    </div>
  );
}
