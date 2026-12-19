"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { approveResume, fetchResume } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import type {
  ParsedResumeDraft,
  ResumeRecord,
  UncertainField,
} from "@/lib/types";

const INPUT_CLASS =
  "h-9 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none";

const LABEL_CLASS =
  "mb-1 block text-[12px] font-medium text-[var(--color-ink-secondary)]";

export default function VerifyResumePage() {
  const params = useParams<{ resumeId: string }>();
  const router = useRouter();
  const resumeId = params?.resumeId;

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [resume, setResume] = useState<ResumeRecord | null>(null);
  const [draft, setDraft] = useState<ParsedResumeDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [includePersonal, setIncludePersonal] = useState(true);
  const [selectedExp, setSelectedExp] = useState<boolean[]>([]);
  const [selectedEdu, setSelectedEdu] = useState<boolean[]>([]);
  const [selectedProj, setSelectedProj] = useState<boolean[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<boolean[]>([]);
  const [selectedCerts, setSelectedCerts] = useState<boolean[]>([]);
  const [selectedAch, setSelectedAch] = useState<boolean[]>([]);

  const loadDraft = useCallback(async () => {
    if (!resumeId) return;
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.replace(`/login?next=/profile/verify/${resumeId}`);
        return;
      }
      setAccessToken(session.access_token);
      const record = await fetchResume(session.access_token, resumeId);
      setResume(record);
      const parsed = record.parsed_data;
      if (parsed) {
        setDraft(structuredClone(parsed));
        setSelectedExp(parsed.experience.map(() => true));
        setSelectedEdu(parsed.education.map(() => true));
        setSelectedProj(parsed.projects.map(() => true));
        setSelectedSkills(parsed.skills.map(() => true));
        setSelectedCerts(parsed.certifications.map(() => true));
        setSelectedAch(parsed.achievements.map(() => true));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load parsed resume draft.");
    } finally {
      setLoading(false);
    }
  }, [resumeId, router]);

  useEffect(() => {
    void loadDraft();
  }, [loadDraft]);

  const flagMap = useMemo(() => {
    const map = new Map<string, UncertainField>();
    for (const flag of resume?.uncertain_fields ?? []) {
      map.set(flag.field_path, flag);
    }
    return map;
  }, [resume]);

  async function handleApprove() {
    if (!accessToken || !resumeId || !draft) return;
    setSaving(true);
    setError(null);
    try {
      await approveResume(accessToken, resumeId, {
        personal: includePersonal ? draft.personal : null,
        experience: draft.experience.filter((_, i) => selectedExp[i]),
        education: draft.education.filter((_, i) => selectedEdu[i]),
        projects: draft.projects.filter((_, i) => selectedProj[i]),
        skills: draft.skills.filter((_, i) => selectedSkills[i]),
        certifications: draft.certifications.filter((_, i) => selectedCerts[i]),
        achievements: draft.achievements.filter((_, i) => selectedAch[i]),
      });
      router.push("/profile");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save approved fields.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (!resume || !draft) {
    return (
      <div className="space-y-6">
        <PageHeader title="Verify parsed resume" description="Review extracted fields before saving." />
        <InlineError message={error ?? "Resume draft not found."} onRetry={() => void loadDraft()} />
        <Link href="/profile" className="text-[13px] font-medium text-[var(--color-accent)] hover:underline">
          Back to profile
        </Link>
      </div>
    );
  }

  const uncertainFields = resume.uncertain_fields ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verify parsed resume"
        description={`Extracted from ${resume.file_name ?? resume.title}. Nothing is saved to your Master Profile until you approve it below.`}
        action={
          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              className="inline-flex h-9 items-center rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-subtle)]"
            >
              Cancel
            </Link>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleApprove()}
              className="inline-flex h-9 cursor-pointer items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving" : "Approve and save"}
            </button>
          </div>
        }
      />

      {error ? <InlineError message={error} /> : null}

      {uncertainFields.length > 0 ? (
        <section
          aria-label="Uncertain fields flagged for review"
          className="rounded-[8px] border border-[var(--color-error-border)] bg-[var(--color-error-surface)] px-5 py-4"
        >
          <h2 className="font-heading text-[14px] font-semibold text-[var(--color-error)]">
            {uncertainFields.length} field{uncertainFields.length === 1 ? "" : "s"} flagged for verification
          </h2>
          <ul className="mt-2 space-y-1.5 text-[13px] text-[var(--color-ink-secondary)]">
            {uncertainFields.map((flag, i) => (
              <li key={`${flag.field_path}-${i}`}>
                <span className="font-mono-data text-[12px] text-[var(--color-error)]">
                  {flag.field_path}
                </span>{" "}
                ({flag.confidence} confidence): {flag.reason}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="rounded-[6px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-4 py-2.5 text-[13px] text-[var(--color-ok)]">
          No uncertain fields flagged. Review the extracted facts below before approving.
        </p>
      )}

      <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
        {/* Personal details */}
        <section className="px-6 py-5">
          <label className="flex items-center gap-2.5 text-[14px] font-semibold text-[var(--color-ink)]">
            <input
              type="checkbox"
              checked={includePersonal}
              onChange={(e) => setIncludePersonal(e.target.checked)}
              className="accent-[var(--color-accent)]"
            />
            Personal details
          </label>
          {includePersonal ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS}>Full name</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.personal.full_name ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, personal: { ...draft.personal, full_name: e.target.value } })
                  }
                />
                <FieldWarning flag={flagMap.get("personal.full_name")} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Headline</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.personal.headline ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, personal: { ...draft.personal, headline: e.target.value } })
                  }
                />
                <FieldWarning flag={flagMap.get("personal.headline")} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Email</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.personal.email ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, personal: { ...draft.personal, email: e.target.value } })
                  }
                />
                <FieldWarning flag={flagMap.get("personal.email")} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Phone</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.personal.phone ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, personal: { ...draft.personal, phone: e.target.value } })
                  }
                />
                <FieldWarning flag={flagMap.get("personal.phone")} />
              </div>
            </div>
          ) : null}
        </section>

        {/* Experience */}
        {draft.experience.length > 0 ? (
          <section className="border-t border-[var(--color-border)] px-6 py-5">
            <h2 className="font-heading text-[15px] font-semibold text-[var(--color-ink)]">
              Experience ({draft.experience.length})
            </h2>
            <div className="mt-3 divide-y divide-[var(--color-border)]">
              {draft.experience.map((item, idx) => (
                <div key={idx} className="py-4 space-y-3">
                  <label className="flex items-center gap-2 text-[13px] font-medium text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={selectedExp[idx] ?? false}
                      onChange={(e) =>
                        setSelectedExp((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    Include {item.title} at {item.company}
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2 pl-6">
                    <div>
                      <label className={LABEL_CLASS}>Company</label>
                      <input
                        className={INPUT_CLASS}
                        value={item.company}
                        onChange={(e) => {
                          const next = [...draft.experience];
                          next[idx] = { ...item, company: e.target.value };
                          setDraft({ ...draft, experience: next });
                        }}
                      />
                      <FieldWarning flag={flagMap.get(`experience[${idx}].company`)} />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Title</label>
                      <input
                        className={INPUT_CLASS}
                        value={item.title}
                        onChange={(e) => {
                          const next = [...draft.experience];
                          next[idx] = { ...item, title: e.target.value };
                          setDraft({ ...draft, experience: next });
                        }}
                      />
                      <FieldWarning flag={flagMap.get(`experience[${idx}].title`)} />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Start date</label>
                      <input
                        className={INPUT_CLASS}
                        value={item.start_date ?? ""}
                        onChange={(e) => {
                          const next = [...draft.experience];
                          next[idx] = { ...item, start_date: e.target.value };
                          setDraft({ ...draft, experience: next });
                        }}
                      />
                      <FieldWarning flag={flagMap.get(`experience[${idx}].start_date`)} />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>End date</label>
                      <input
                        className={INPUT_CLASS}
                        value={item.end_date ?? ""}
                        onChange={(e) => {
                          const next = [...draft.experience];
                          next[idx] = { ...item, end_date: e.target.value };
                          setDraft({ ...draft, experience: next });
                        }}
                      />
                      <FieldWarning flag={flagMap.get(`experience[${idx}].end_date`)} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Education */}
        {draft.education.length > 0 ? (
          <section className="border-t border-[var(--color-border)] px-6 py-5">
            <h2 className="font-heading text-[15px] font-semibold text-[var(--color-ink)]">
              Education ({draft.education.length})
            </h2>
            <div className="mt-3 divide-y divide-[var(--color-border)]">
              {draft.education.map((item, idx) => (
                <div key={idx} className="py-3.5 space-y-2">
                  <label className="flex items-center gap-2 text-[13px] font-medium text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={selectedEdu[idx] ?? false}
                      onChange={(e) =>
                        setSelectedEdu((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    {item.degree}, {item.institution}
                  </label>
                  <div className="grid gap-3 pl-6 sm:grid-cols-3">
                    <div>
                      <label className={LABEL_CLASS}>Institution</label>
                      <input
                        className={INPUT_CLASS}
                        value={item.institution}
                        onChange={(e) => {
                          const next = [...draft.education];
                          next[idx] = { ...item, institution: e.target.value };
                          setDraft({ ...draft, education: next });
                        }}
                      />
                      <FieldWarning flag={flagMap.get(`education[${idx}].institution`)} />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Degree</label>
                      <input
                        className={INPUT_CLASS}
                        value={item.degree}
                        onChange={(e) => {
                          const next = [...draft.education];
                          next[idx] = { ...item, degree: e.target.value };
                          setDraft({ ...draft, education: next });
                        }}
                      />
                      <FieldWarning flag={flagMap.get(`education[${idx}].degree`)} />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Grade</label>
                      <input
                        className={INPUT_CLASS}
                        value={item.grade ?? ""}
                        onChange={(e) => {
                          const next = [...draft.education];
                          next[idx] = { ...item, grade: e.target.value };
                          setDraft({ ...draft, education: next });
                        }}
                      />
                      <FieldWarning flag={flagMap.get(`education[${idx}].grade`)} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Projects */}
        {draft.projects.length > 0 ? (
          <section className="border-t border-[var(--color-border)] px-6 py-5">
            <h2 className="font-heading text-[15px] font-semibold text-[var(--color-ink)]">
              Projects ({draft.projects.length})
            </h2>
            <ul className="mt-3 divide-y divide-[var(--color-border)]">
              {draft.projects.map((item, idx) => (
                <li key={idx} className="py-2.5 text-[13px]">
                  <label className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedProj[idx] ?? false}
                      onChange={(e) =>
                        setSelectedProj((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                      }
                      className="mt-1 accent-[var(--color-accent)]"
                    />
                    <span>
                      <span className="block font-medium text-[var(--color-ink)]">{item.name}</span>
                      {item.description ? (
                        <span className="block text-[var(--color-muted)]">{item.description}</span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Skills */}
        {draft.skills.length > 0 ? (
          <section className="border-t border-[var(--color-border)] px-6 py-5">
            <h2 className="font-heading text-[15px] font-semibold text-[var(--color-ink)]">
              Skills ({draft.skills.length})
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {draft.skills.map((skill, idx) => (
                <label
                  key={idx}
                  className="flex items-center justify-between border-b border-[var(--color-border)] py-1.5 text-[13px]"
                >
                  <span className="flex items-center gap-2 text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={selectedSkills[idx] ?? false}
                      onChange={(e) =>
                        setSelectedSkills((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    {skill.name}
                  </span>
                  <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
                    {skill.category}
                  </span>
                </label>
              ))}
            </div>
          </section>
        ) : null}

        {/* Certifications & Achievements */}
        {draft.certifications.length > 0 ? (
          <section className="border-t border-[var(--color-border)] px-6 py-5">
            <h2 className="font-heading text-[15px] font-semibold text-[var(--color-ink)]">
              Certifications ({draft.certifications.length})
            </h2>
            <ul className="mt-2 divide-y divide-[var(--color-border)]">
              {draft.certifications.map((item, idx) => (
                <li key={idx} className="py-2 text-[13px]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedCerts[idx] ?? false}
                      onChange={(e) =>
                        setSelectedCerts((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    <span className="text-[var(--color-ink)]">{item.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {draft.achievements.length > 0 ? (
          <section className="border-t border-[var(--color-border)] px-6 py-5">
            <h2 className="font-heading text-[15px] font-semibold text-[var(--color-ink)]">
              Achievements ({draft.achievements.length})
            </h2>
            <ul className="mt-2 divide-y divide-[var(--color-border)]">
              {draft.achievements.map((item, idx) => (
                <li key={idx} className="py-2 text-[13px]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedAch[idx] ?? false}
                      onChange={(e) =>
                        setSelectedAch((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    <span className="text-[var(--color-ink)]">{item.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function FieldWarning({ flag }: { flag?: UncertainField }) {
  if (!flag) return null;
  return (
    <p className="mt-1 text-[12px] text-[var(--color-error)]">
      Verify ({flag.confidence}): {flag.reason}
    </p>
  );
}
