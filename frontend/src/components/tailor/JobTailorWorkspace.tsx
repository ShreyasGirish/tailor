"use client";

import {
  ArrowLeft,
  BookmarkSimple,
  Check,
  Copy,
  DownloadSimple,
  FileArrowUp,
  FloppyDisk,
  PaperPlaneTilt,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { TailorLoader } from "@/components/ui/TailorLoader";
import {
  analyzeJobFile,
  analyzeJobText,
  createApplication,
  downloadResumeExport,
  fetchJobs,
  fetchMasterProfile,
  fetchTailoredForJob,
  generateOutreachKit,
  tailorResumeForJob,
  updateTailoredResume,
} from "@/lib/api";
import { getCached, invalidateCache, setCached } from "@/lib/cache";
import { createClient } from "@/lib/supabase/client";
import type {
  ATSDimensionScore,
  JobWithAnalysis,
  OutreachKit,
  TailoredResumeDraft,
  TailoredResumeResponse,
} from "@/lib/types";

type InputMode = "paste" | "file";
type LeftTab = "ats" | "gaps" | "jd";

export function JobTailorWorkspace() {
  const router = useRouter();

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileEmpty, setProfileEmpty] = useState(false);
  const [jobs, setJobs] = useState<JobWithAnalysis[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobWithAnalysis | null>(null);
  const [tailored, setTailored] = useState<TailoredResumeResponse | null>(null);
  const [editableDraft, setEditableDraft] = useState<TailoredResumeDraft | null>(null);
  const [skillsInput, setSkillsInput] = useState("");
  const [showDiff, setShowDiff] = useState(true);
  const [leftTab, setLeftTab] = useState<LeftTab>("jd");

  const [inputMode, setInputMode] = useState<InputMode>("paste");
  const [jdText, setJdText] = useState("");
  const [titleOverride, setTitleOverride] = useState("");
  const [companyOverride, setCompanyOverride] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "docx" | null>(null);
  const [savingApp, setSavingApp] = useState(false);
  const [savedAppId, setSavedAppId] = useState<string | null>(null);
  const [outreachKit, setOutreachKit] = useState<OutreachKit | null>(null);
  const [generatingOutreach, setGeneratingOutreach] = useState(false);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<"dm" | "email" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const hydrate = useCallback(async () => {
    const cachedJobs = getCached<JobWithAnalysis[]>("jobs:list");
    const cachedProfile = getCached<{
      education: unknown[];
      experience: unknown[];
      projects: unknown[];
      skills: unknown[];
      certifications: unknown[];
      achievements: unknown[];
    }>("profile:master");
    if (cachedJobs) {
      setJobs(cachedJobs);
      setLoading(false);
    } else {
      setLoading(true);
    }
    if (cachedProfile) {
      setProfileEmpty(
        cachedProfile.education.length === 0 &&
          cachedProfile.experience.length === 0 &&
          cachedProfile.projects.length === 0 &&
          cachedProfile.skills.length === 0 &&
          cachedProfile.certifications.length === 0 &&
          cachedProfile.achievements.length === 0
      );
    }
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.replace("/login?next=/job-tailor");
        return;
      }

      setAccessToken(session.access_token);
      const [master, savedJobs] = await Promise.all([
        fetchMasterProfile(session.access_token),
        fetchJobs(session.access_token),
      ]);

      const isEmpty =
        master.education.length === 0 &&
        master.experience.length === 0 &&
        master.projects.length === 0 &&
        master.skills.length === 0 &&
        master.certifications.length === 0 &&
        master.achievements.length === 0;
      setProfileEmpty(isEmpty);
      setJobs(savedJobs);
      setCached("profile:master", master);
      setCached("jobs:list", savedJobs);
    } catch (err) {
      if (!cachedJobs) {
        setError(err instanceof Error ? err.message : "Could not load Job Tailor workspace.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  async function selectExistingJob(job: JobWithAnalysis) {
    if (!accessToken) return;
    setSelectedJob(job);
    setTailored(null);
    setEditableDraft(null);
    setSavedAppId(null);
    setOutreachKit(null);
    setOutreachOpen(false);
    setLeftTab("jd");
    setError(null);
    setNotice(null);
    try {
      const versions = await fetchTailoredForJob(accessToken, job.id);
      if (versions.length > 0) {
        const latest = versions[0];
        setTailored(latest);
        setEditableDraft(structuredClone(latest.tailored_resume));
        setSkillsInput(latest.tailored_resume.skills.join(", "));
        setLeftTab("ats");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load saved tailored versions.");
    }
  }

  async function handleAnalyze(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    setError(null);
    setNotice(null);
    setAnalyzing(true);
    try {
      let job: JobWithAnalysis;
      if (inputMode === "file") {
        if (!jdFile) {
          setError("Choose a PDF or DOCX job description file first.");
          return;
        }
        job = await analyzeJobFile(
          accessToken,
          jdFile,
          titleOverride.trim() || undefined,
          companyOverride.trim() || undefined
        );
      } else {
        if (jdText.trim().length < 20) {
          setError("Paste at least 20 characters of the job description.");
          return;
        }
        job = await analyzeJobText(accessToken, {
          raw_description: jdText.trim(),
          title_override: titleOverride.trim() || undefined,
          company_override: companyOverride.trim() || undefined,
        });
      }

      setJobs((prev) => [job, ...prev.filter((item) => item.id !== job.id)]);
      setSelectedJob(job);
      setTailored(null);
      setEditableDraft(null);
      setSavedAppId(null);
      setOutreachKit(null);
      setOutreachOpen(false);
      setLeftTab("jd");
      setNotice("Job description analyzed. Review the requirements and click Tailor resume.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze job description.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleTailor() {
    if (!accessToken || !selectedJob) return;
    setError(null);
    setNotice(null);
    setTailoring(true);
    try {
      const result = await tailorResumeForJob(accessToken, selectedJob.id);
      setTailored(result);
      setEditableDraft(structuredClone(result.tailored_resume));
      setSkillsInput(result.tailored_resume.skills.join(", "));
      setOutreachKit(null);
      setOutreachOpen(false);
      setLeftTab("ats");
      setNotice("Tailored resume created from your verified Master Profile.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not tailor resume for this job.");
    } finally {
      setTailoring(false);
    }
  }

  async function handleSaveEdits() {
    if (!accessToken || !tailored || !editableDraft) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const nextSkills = skillsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const payloadDraft: TailoredResumeDraft = {
        ...editableDraft,
        skills: nextSkills,
      };
      const updated = await updateTailoredResume(accessToken, tailored.id, {
        title: tailored.title,
        tailored_resume: payloadDraft,
      });
      setTailored(updated);
      setEditableDraft(structuredClone(updated.tailored_resume));
      setSkillsInput(updated.tailored_resume.skills.join(", "));
      setNotice("Edits saved and ATS score updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save edits.");
    } finally {
      setSaving(false);
    }
  }

  async function handleExport(format: "pdf" | "docx") {
    if (!accessToken || !tailored) return;
    setError(null);
    setExporting(format);
    try {
      const { blob, filename } = await downloadResumeExport(accessToken, tailored.id, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not export ${format.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  }

  async function handleSaveToApplications() {
    if (!accessToken || !selectedJob) return;
    setError(null);
    setNotice(null);
    setSavingApp(true);
    try {
      const app = await createApplication(accessToken, {
        company: selectedJob.company || "Company not specified",
        job_title: selectedJob.title,
        job_id: selectedJob.id,
        resume_id: tailored?.id ?? null,
        status: "Saved",
        notes: tailored
          ? `ATS score: ${tailored.ats_analysis.overall_score}/100`
          : null,
      });
      setSavedAppId(app.id);
      invalidateCache("applications:");
      setNotice("Saved to Applications tracker.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save to Applications.");
    } finally {
      setSavingApp(false);
    }
  }

  function handleFilePick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setJdFile(file);
  }

  async function handleOutreachKit() {
    if (!accessToken || !tailored) return;
    if (outreachKit) {
      setOutreachOpen((prev) => !prev);
      return;
    }
    setError(null);
    setOutreachOpen(true);
    setGeneratingOutreach(true);
    try {
      const kit = await generateOutreachKit(accessToken, tailored.id);
      setOutreachKit(kit);
    } catch (err) {
      setOutreachOpen(false);
      setError(err instanceof Error ? err.message : "Could not generate Outreach Kit.");
    } finally {
      setGeneratingOutreach(false);
    }
  }

  async function copyOutreachText(kind: "dm" | "email", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(kind);
      window.setTimeout(() => setCopiedField((prev) => (prev === kind ? null : prev)), 2000);
    } catch {
      setError("Clipboard permission denied. Copy the text manually.");
    }
  }

  if (loading) {
    return (
      <div className="space-y-8" aria-busy="true">
        <div className="space-y-2 border-b border-[var(--color-border)] pb-6">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="sheet-dossier space-y-4 p-6">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-10 w-52" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Tailor"
        description="Analyze a job description against your verified Master Profile, inspect cited ATS scores, edit tailored bullets, and export ATS-safe PDF or DOCX."
        action={
          selectedJob ? (
            <button
              type="button"
              onClick={() => {
                setSelectedJob(null);
                setTailored(null);
                setEditableDraft(null);
                setError(null);
                setNotice(null);
              }}
              className="btn-secondary h-9 px-3.5 text-[13px]"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              New job description
            </button>
          ) : null
        }
      />

      {profileEmpty ? (
        <div className="panel-dossier flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[13px]">
          <div>
            <p className="font-semibold text-[var(--color-ink)]">
              Your Master Career Profile is empty
            </p>
            <p className="text-[var(--color-muted)]">
              You can analyze a job description now, but add your education, projects, experience,
              or skills in Profile before tailoring a resume.
            </p>
          </div>
          <Link href="/profile" className="btn-primary h-9 px-3.5 text-[12px]">
            Open Profile
          </Link>
        </div>
      ) : null}

      {error ? <InlineError message={error} /> : null}
      {notice ? (
        <p className="rounded-[4px] border-[1.5px] border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--color-ok)]">
          {notice}
        </p>
      ) : null}

      {/* ==================================================================
          STEP 1 — JD Input Panel + Recent Jobs
         ================================================================== */}
      {!selectedJob ? (
        <div className="space-y-6">
          <form onSubmit={(e) => void handleAnalyze(e)} className="sheet-dossier p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
              <h2 className="font-heading text-[18px] font-semibold text-[var(--color-ink)]">
                Step 1: Add a job description
              </h2>
              <div className="inline-flex rounded-[4px] border-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => setInputMode("paste")}
                  className={`cursor-pointer rounded-[3px] px-3 py-1 font-semibold transition-colors ${
                    inputMode === "paste"
                      ? "bg-[var(--color-surface)] text-[var(--color-ink)]"
                      : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  Paste text
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("file")}
                  className={`cursor-pointer rounded-[3px] px-3 py-1 font-semibold transition-colors ${
                    inputMode === "file"
                      ? "bg-[var(--color-surface)] text-[var(--color-ink)]"
                      : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  Upload PDF / DOCX
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="jd-title"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Job title (optional override)
                </label>
                <input
                  id="jd-title"
                  className="input-dossier h-9 w-full px-3 text-[13px]"
                  placeholder="e.g. Junior Backend Engineer"
                  value={titleOverride}
                  onChange={(e) => setTitleOverride(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="jd-company"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Company (optional override)
                </label>
                <input
                  id="jd-company"
                  className="input-dossier h-9 w-full px-3 text-[13px]"
                  placeholder="e.g. Northwind Labs"
                  value={companyOverride}
                  onChange={(e) => setCompanyOverride(e.target.value)}
                />
              </div>
            </div>

            {inputMode === "paste" ? (
              <div>
                <label
                  htmlFor="jd-text"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Job description text
                </label>
                <textarea
                  id="jd-text"
                  rows={10}
                  required
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste the full job posting including responsibilities, required skills, preferred qualifications, and education requirements."
                  className="input-dossier w-full px-3 py-2.5 text-[13px] leading-[21px]"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="jd-file"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Job description file (PDF or DOCX, max 10 MB)
                </label>
                <label
                  htmlFor="jd-file"
                  className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[4px] border-[1.5px] border-dashed border-[var(--color-ink)] bg-[var(--color-paper)] px-6 py-10 text-center transition-colors hover:bg-[var(--color-surface-subtle)]"
                >
                  <FileArrowUp size={24} weight="regular" aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-[var(--color-ink)]">
                    {jdFile ? jdFile.name : "Choose a PDF or DOCX file"}
                  </span>
                  <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                    Text is extracted securely before analysis
                  </span>
                </label>
                <input
                  id="jd-file"
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFilePick}
                  className="sr-only"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={analyzing}
                className="btn-primary h-10 px-5 text-[13px]"
              >
                {analyzing ? (
                  <TailorLoader size="sm" tone="inverse" label="Analyzing JD" />
                ) : (
                  "Analyze Job Description"
                )}
              </button>
              <span className="text-[12px] text-[var(--color-muted)]">
                Your resume and job descriptions are private and never used to train AI.
              </span>
            </div>
          </form>

          {jobs.length > 0 ? (
            <section className="sheet-dossier overflow-hidden" aria-labelledby="recent-jobs-heading">
              <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-6 py-3">
                <h2
                  id="recent-jobs-heading"
                  className="font-mono-data text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Recent analyzed roles ({jobs.length})
                </h2>
              </div>
              <ul className="divide-y divide-[var(--color-border)]">
                {jobs.map((job) => (
                  <li key={job.id}>
                    <button
                      type="button"
                      onClick={() => void selectExistingJob(job)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-3.5 text-left transition-colors hover:bg-[var(--color-surface-subtle)]"
                    >
                      <div>
                        <p className="text-[14px] font-semibold text-[var(--color-ink)]">
                          {job.title}
                        </p>
                        <p className="text-[12px] text-[var(--color-muted)]">
                          {job.company || "Company not specified"}
                          {job.analysis.seniority_level ? ` — ${job.analysis.seniority_level}` : ""}
                        </p>
                      </div>
                      <span className="font-mono-data text-[11px] font-medium text-[var(--color-accent)]">
                        Open
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : (
        /* ==================================================================
           STEP 2 — Split-Screen Tailoring & ATS Workspace
           ================================================================== */
        <div className="grid items-start gap-6 lg:grid-cols-[0.94fr_1.06fr]">
          {/* LEFT PANE: Role Header + 3 Clean Tabs (ATS Score | Missing Gaps | JD Summary) */}
          <div className="space-y-6">
            <section className="sheet-dossier overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] p-6 pb-4">
                <div>
                  <h2 className="font-heading text-[20px] leading-[26px] font-semibold text-[var(--color-ink)]">
                    {selectedJob.title}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--color-muted)]">
                    {selectedJob.company || "Company not specified"}
                    {selectedJob.analysis.seniority_level
                      ? ` · ${selectedJob.analysis.seniority_level}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={tailoring || profileEmpty}
                  onClick={() => void handleTailor()}
                  className="btn-primary h-9 px-4 text-[13px]"
                >
                  {tailoring
                    ? "Tailoring resume"
                    : tailored
                      ? "Re-run tailoring"
                      : "Tailor resume"}
                </button>
              </div>

              {/* 3-Tab Switcher */}
              <div
                role="tablist"
                aria-label="Job analysis and ATS tabs"
                className="flex border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] px-4"
              >
                {[
                  {
                    id: "ats" as const,
                    label: tailored
                      ? `ATS Score (${tailored.ats_analysis.overall_score})`
                      : "ATS Score",
                  },
                  {
                    id: "gaps" as const,
                    label: editableDraft
                      ? `Missing Gaps (${editableDraft.missing_gaps.length})`
                      : "Missing Gaps",
                  },
                  { id: "jd" as const, label: "JD Summary" },
                ].map((tab) => {
                  const active = leftTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setLeftTab(tab.id)}
                      className={`cursor-pointer border-b-2 px-3 py-2.5 font-mono-data text-[12px] font-semibold transition-colors ${
                        active
                          ? "border-[var(--color-accent)] text-[var(--color-ink)]"
                          : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab 1: ATS Score (Before -> After + Cited Dimensions) */}
              {leftTab === "ats" ? (
                <div className="p-6 space-y-5">
                  {tailored ? (
                    <>
                      {/* Before -> After ATS Comparison Bar */}
                      <div className="rounded-[4px] border-[1.5px] border-[var(--color-ink)] bg-[var(--color-paper)] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
                              ATS Compatibility (Before → After)
                            </p>
                            {tailored.baseline_ats ? (
                              <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono-data text-[14px]">
                                <span className="text-[var(--color-muted)]">
                                  Baseline:{" "}
                                  <strong className="text-[var(--color-ink)]">
                                    {tailored.baseline_ats.overall_score}/100
                                  </strong>
                                </span>
                                <span aria-hidden="true" className="text-[var(--color-muted)]">
                                  →
                                </span>
                                <span className="text-[var(--color-ink)]">
                                  Tailored:{" "}
                                  <strong className="text-[var(--color-ink)]">
                                    {tailored.ats_analysis.overall_score}/100
                                  </strong>
                                </span>
                                {(() => {
                                  const delta =
                                    tailored.ats_analysis.overall_score -
                                    tailored.baseline_ats.overall_score;
                                  return (
                                    <span
                                      className={`rounded-[3px] border px-1.5 py-0.5 text-[11px] font-semibold ${
                                        delta >= 0
                                          ? "border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                                          : "border-[var(--color-error-border)] bg-[var(--color-error-surface)] text-[var(--color-error)]"
                                      }`}
                                    >
                                      {delta >= 0 ? `+${delta}` : delta}
                                    </span>
                                  );
                                })()}
                              </div>
                            ) : (
                              <p className="mt-1 font-mono-data text-[14px] text-[var(--color-ink)]">
                                Tailored: <strong>{tailored.ats_analysis.overall_score}/100</strong>
                              </p>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="font-sans text-[30px] leading-[32px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--color-ink)]">
                              {tailored.ats_analysis.overall_score}
                            </span>
                            <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
                              /100
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="divide-y divide-[var(--color-border)]">
                        {[
                          tailored.ats_analysis.keyword_coverage,
                          tailored.ats_analysis.required_skill_match,
                          tailored.ats_analysis.section_completeness,
                          tailored.ats_analysis.parsing_structure,
                        ].map((dim) => (
                          <ATSDimensionRow key={dim.name} dimension={dim} />
                        ))}
                      </div>

                      {tailored.ats_analysis.formatting_risks.length > 0 ? (
                        <div className="border-t border-[var(--color-border)] pt-4">
                          <h3 className="text-[12px] font-semibold text-[var(--color-ink)]">
                            Formatting risks
                          </h3>
                          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12px] text-[var(--color-muted)]">
                            {tailored.ats_analysis.formatting_risks.map((risk, i) => (
                              <li key={i}>{risk}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {tailored.ats_analysis.notes.length > 0 ? (
                        <div className="border-t border-[var(--color-border)] pt-3 font-mono-data text-[11px] text-[var(--color-info)]">
                          {tailored.ats_analysis.notes.join(" | ")}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className="space-y-2 py-2 text-[13px] text-[var(--color-muted)]">
                      <p className="font-semibold text-[var(--color-ink)]">
                        ATS score not generated yet
                      </p>
                      <p>
                        Click <strong>Tailor resume</strong> above to measure your baseline Master
                        Profile score against this job description and generate a tailored draft.
                      </p>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Tab 2: Missing Gaps */}
              {leftTab === "gaps" ? (
                <div className="p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
                      Actionable gaps
                    </h3>
                    <Link
                      href="/profile"
                      className="text-[12px] font-semibold text-[var(--color-accent)] underline underline-offset-4"
                    >
                      Add to Profile
                    </Link>
                  </div>

                  {!editableDraft ? (
                    <p className="text-[13px] text-[var(--color-muted)]">
                      Run <strong>Tailor resume</strong> above to compare this job&apos;s
                      requirements against your verified Master Profile.
                    </p>
                  ) : editableDraft.missing_gaps.length === 0 ? (
                    <p className="rounded-[4px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-4 py-3 text-[13px] text-[var(--color-ok)]">
                      No major gaps flagged — your verified profile covers the core requirements.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--color-border)] text-[13px]">
                      {editableDraft.missing_gaps.map((gap, i) => (
                        <li key={i} className="py-3 first:pt-0 last:pb-0">
                          <p className="font-semibold text-[var(--color-ink)]">
                            {gap.requirement}{" "}
                            <span className="font-mono-data text-[11px] font-normal text-[var(--color-error)]">
                              ({gap.category.replace("_", " ")})
                            </span>
                          </p>
                          <p className="mt-0.5 text-[12px] text-[var(--color-ink-secondary)]">
                            {gap.reason} {gap.suggestion_for_user}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              {/* Tab 3: JD Summary */}
              {leftTab === "jd" ? (
                <div className="p-6 space-y-5">
                  <div className="space-y-4 text-[13px]">
                    <TagGroup
                      label="Mandatory skills"
                      items={selectedJob.analysis.mandatory_skills}
                      tone="ink"
                    />
                    <TagGroup
                      label="Preferred skills"
                      items={selectedJob.analysis.preferred_skills}
                      tone="muted"
                    />
                    <TagGroup
                      label="Important keywords"
                      items={selectedJob.analysis.important_keywords}
                      tone="info"
                    />
                  </div>

                  {selectedJob.analysis.responsibilities.length > 0 ? (
                    <div className="border-t border-[var(--color-border)] pt-4">
                      <h3 className="text-[12px] font-semibold text-[var(--color-ink)]">
                        Key responsibilities
                      </h3>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] leading-[20px] text-[var(--color-ink-secondary)]">
                        {selectedJob.analysis.responsibilities.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {selectedJob.analysis.likely_interview_topics.length > 0 ? (
                    <div className="border-t border-[var(--color-border)] pt-4">
                      <h3 className="text-[12px] font-semibold text-[var(--color-ink)]">
                        Likely interview topics
                      </h3>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {selectedJob.analysis.likely_interview_topics.map((topic, i) => (
                          <li
                            key={i}
                            className="rounded-[4px] border border-[var(--color-border)] bg-[var(--color-paper)] px-2 py-0.5 font-mono-data text-[11px] text-[var(--color-ink-secondary)]"
                          >
                            {topic}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>

          {/* RIGHT PANE: Editable Tailored Resume + Cobalt Inline Diff + Export */}
          <div className="sheet-dossier overflow-hidden">
            {tailoring ? (
              <div className="space-y-4 p-6" aria-busy="true">
                <TailorLoader label="Tailoring resume from verified Master Profile" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : !editableDraft || !tailored ? (
              <div className="flex flex-col items-start gap-2.5 p-8">
                <h2 className="font-heading text-[20px] font-semibold text-[var(--color-ink)]">
                  Ready to tailor your resume
                </h2>
                <p className="max-w-[46ch] text-[14px] leading-[22px] text-[var(--color-muted)]">
                  Click <strong>Tailor resume</strong> in the job header to rewrite and reorder
                  your verified Master Profile bullets for this role. Every change cites its
                  original text, and missing skills are flagged rather than invented.
                </p>
              </div>
            ) : (
              <div>
                {/* Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-2 py-0.5 font-mono-data text-[11px] font-medium text-[var(--color-ok)]">
                      <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-[1px] bg-[var(--color-ok)]" />
                      0 fabricated claims
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-[var(--color-ink)]">
                      <input
                        type="checkbox"
                        checked={showDiff}
                        onChange={(e) => setShowDiff(e.target.checked)}
                        className="accent-[var(--color-info)]"
                      />
                      Show diff
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingApp || savedAppId !== null}
                      onClick={() => void handleSaveToApplications()}
                      className="btn-secondary h-8 px-3 text-[12px]"
                    >
                      <BookmarkSimple size={13} weight="bold" aria-hidden="true" />
                      {savedAppId
                        ? "Saved to Applications"
                        : savingApp
                          ? "Saving"
                          : "Save to Applications"}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveEdits()}
                      className="btn-secondary h-8 px-3 text-[12px]"
                    >
                      <FloppyDisk size={13} weight="bold" aria-hidden="true" />
                      {saving ? "Saving" : "Save changes"}
                    </button>
                    <button
                      type="button"
                      disabled={exporting !== null}
                      onClick={() => void handleExport("pdf")}
                      className="btn-primary h-8 px-3 text-[12px]"
                    >
                      <DownloadSimple size={13} weight="bold" aria-hidden="true" />
                      {exporting === "pdf" ? "Exporting" : "Export PDF"}
                    </button>
                    <button
                      type="button"
                      disabled={exporting !== null}
                      onClick={() => void handleExport("docx")}
                      className="btn-secondary h-8 px-3 text-[12px]"
                    >
                      <DownloadSimple size={13} weight="bold" aria-hidden="true" />
                      {exporting === "docx" ? "Exporting" : "Export DOCX"}
                    </button>
                    <button
                      type="button"
                      disabled={generatingOutreach}
                      onClick={() => void handleOutreachKit()}
                      className="btn-secondary h-8 px-3 text-[12px]"
                    >
                      <PaperPlaneTilt size={13} weight="bold" aria-hidden="true" />
                      {generatingOutreach ? "Drafting" : "Outreach Kit"}
                    </button>
                  </div>
                </div>

                {outreachOpen ? (
                  <div className="border-b-[1.5px] border-[var(--color-border-strong)] bg-[var(--color-paper)] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
                        Outreach &amp; Cover Note Kit
                      </h3>
                      <button
                        type="button"
                        onClick={() => setOutreachOpen(false)}
                        className="cursor-pointer font-mono-data text-[11px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                      >
                        Close
                      </button>
                    </div>

                    {generatingOutreach ? (
                      <TailorLoader size="sm" label="Drafting outreach kit..." />
                    ) : outreachKit ? (
                      <div className="space-y-4">
                        <div className="rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-data text-[11px] font-semibold text-[var(--color-ink)]">
                              LinkedIn DM ({outreachKit.linkedin_dm.length}/300 chars)
                            </span>
                            <button
                              type="button"
                              onClick={() => void copyOutreachText("dm", outreachKit.linkedin_dm)}
                              className="btn-secondary h-7 px-2.5 text-[11px]"
                            >
                              {copiedField === "dm" ? (
                                <>
                                  <Check size={12} weight="bold" aria-hidden="true" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy size={12} weight="bold" aria-hidden="true" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-[13px] leading-[20px] text-[var(--color-ink)]">
                            {outreachKit.linkedin_dm}
                          </p>
                        </div>

                        <div className="rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-data text-[11px] font-semibold text-[var(--color-ink)]">
                              Cover Note / Cold Email
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copyOutreachText(
                                  "email",
                                  `Subject: ${outreachKit.cold_email_subject}\n\n${outreachKit.cold_email_body}`
                                )
                              }
                              className="btn-secondary h-7 px-2.5 text-[11px]"
                            >
                              {copiedField === "email" ? (
                                <>
                                  <Check size={12} weight="bold" aria-hidden="true" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy size={12} weight="bold" aria-hidden="true" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                          <p className="font-mono-data text-[12px] font-semibold text-[var(--color-ink-secondary)]">
                            Subject: {outreachKit.cold_email_subject}
                          </p>
                          <p className="whitespace-pre-line text-[13px] leading-[20px] text-[var(--color-ink)]">
                            {outreachKit.cold_email_body}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Editable Resume Document Body */}
                <div className="divide-y divide-[var(--color-border)] px-6">
                  <div className="py-5 space-y-3">
                    <p className="font-heading text-[22px] font-semibold text-[var(--color-ink)]">
                      {editableDraft.full_name || "Your Name"}
                    </p>
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                        Target headline
                      </label>
                      <input
                        className="input-dossier h-9 w-full px-3 text-[13px]"
                        value={editableDraft.headline}
                        onChange={(e) =>
                          setEditableDraft({ ...editableDraft, headline: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]">
                        Summary
                      </label>
                      <textarea
                        rows={3}
                        className="input-dossier w-full px-3 py-2 text-[13px] leading-[20px]"
                        value={editableDraft.summary}
                        onChange={(e) =>
                          setEditableDraft({ ...editableDraft, summary: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  {/* Skills */}
                  <div className="py-5">
                    <label
                      htmlFor="tailored-skills"
                      className="mb-1 block font-heading text-[16px] font-semibold text-[var(--color-ink)]"
                    >
                      Skills (reordered by relevance)
                    </label>
                    <input
                      id="tailored-skills"
                      className="input-dossier h-9 w-full px-3 text-[13px]"
                      value={skillsInput}
                      onChange={(e) => setSkillsInput(e.target.value)}
                    />
                  </div>

                  {/* Experience */}
                  {editableDraft.experience.length > 0 ? (
                    <div className="py-5 space-y-5">
                      <h3 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
                        Experience
                      </h3>
                      {editableDraft.experience.map((exp, expIdx) => (
                        <div key={exp.source_id} className="space-y-2.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-[14px] font-semibold text-[var(--color-ink)]">
                              {exp.title} — {exp.company}
                            </p>
                            <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                              {exp.start_date || ""} {exp.is_current ? "– Present" : exp.end_date ? `– ${exp.end_date}` : ""}
                            </span>
                          </div>
                          {exp.bullets.map((bullet, bIdx) => (
                            <div key={`${exp.source_id}-${bIdx}`} className="space-y-1.5">
                              {showDiff ? (
                                <p className="rounded-[4px] border border-[var(--color-border)] bg-[var(--color-paper)] px-3 py-1.5 text-[12px] text-[var(--color-muted)]">
                                  <span className="font-mono-data font-medium">Original:</span>{" "}
                                  {bullet.original_text}
                                </p>
                              ) : null}
                              <textarea
                                rows={2}
                                className={`input-dossier w-full px-3 py-1.5 text-[13px] leading-[19px] ${
                                  showDiff && bullet.tailored_text !== bullet.original_text
                                    ? "bg-[var(--color-info-surface)] text-[var(--color-info)]"
                                    : ""
                                }`}
                                value={bullet.tailored_text}
                                onChange={(e) => {
                                  const nextExp = [...editableDraft.experience];
                                  const nextBullets = [...exp.bullets];
                                  nextBullets[bIdx] = {
                                    ...bullet,
                                    tailored_text: e.target.value,
                                  };
                                  nextExp[expIdx] = { ...exp, bullets: nextBullets };
                                  setEditableDraft({ ...editableDraft, experience: nextExp });
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* Projects */}
                  {editableDraft.projects.length > 0 ? (
                    <div className="py-5 space-y-5">
                      <h3 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
                        Projects
                      </h3>
                      {editableDraft.projects.map((proj, pIdx) => (
                        <div key={proj.source_id} className="space-y-2.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-[14px] font-semibold text-[var(--color-ink)]">
                              {proj.name}
                              {proj.role ? ` — ${proj.role}` : ""}
                            </p>
                            <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                              {proj.technologies.join(", ")}
                            </span>
                          </div>
                          {proj.bullets.map((bullet, bIdx) => (
                            <div key={`${proj.source_id}-${bIdx}`} className="space-y-1.5">
                              {showDiff ? (
                                <p className="rounded-[4px] border border-[var(--color-border)] bg-[var(--color-paper)] px-3 py-1.5 text-[12px] text-[var(--color-muted)]">
                                  <span className="font-mono-data font-medium">Original:</span>{" "}
                                  {bullet.original_text}
                                </p>
                              ) : null}
                              <textarea
                                rows={2}
                                className={`input-dossier w-full px-3 py-1.5 text-[13px] leading-[19px] ${
                                  showDiff && bullet.tailored_text !== bullet.original_text
                                    ? "bg-[var(--color-info-surface)] text-[var(--color-info)]"
                                    : ""
                                }`}
                                value={bullet.tailored_text}
                                onChange={(e) => {
                                  const nextProj = [...editableDraft.projects];
                                  const nextBullets = [...proj.bullets];
                                  nextBullets[bIdx] = {
                                    ...bullet,
                                    tailored_text: e.target.value,
                                  };
                                  nextProj[pIdx] = { ...proj, bullets: nextBullets };
                                  setEditableDraft({ ...editableDraft, projects: nextProj });
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* Education */}
                  {editableDraft.education.length > 0 ? (
                    <div className="py-5 space-y-2.5">
                      <h3 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
                        Education
                      </h3>
                      {editableDraft.education.map((edu) => (
                        <div key={edu.source_id} className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                          <div>
                            <p className="font-semibold text-[var(--color-ink)]">
                              {edu.degree}
                              {edu.field_of_study ? `, ${edu.field_of_study}` : ""}
                            </p>
                            <p className="text-[var(--color-muted)]">
                              {edu.institution}
                              {edu.grade ? ` (${edu.grade})` : ""}
                            </p>
                          </div>
                          <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                            {edu.start_date ? `${edu.start_date} – ` : ""}
                            {edu.end_date || ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TagGroup({
  label,
  items,
  tone,
}: {
  label: string;
  items: string[];
  tone: "ink" | "muted" | "info";
}) {
  if (items.length === 0) return null;
  const cls =
    tone === "info"
      ? "border-[var(--color-info-border)]/40 bg-[var(--color-info-surface)] text-[var(--color-info)]"
      : tone === "ink"
        ? "border-[var(--color-ink)] bg-[var(--color-surface)] text-[var(--color-ink)]"
        : "border-[var(--color-border)] bg-[var(--color-paper)] text-[var(--color-muted)]";

  return (
    <div>
      <h3 className="text-[12px] font-semibold text-[var(--color-ink)]">{label}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((item, i) => (
          <li
            key={i}
            className={`rounded-[4px] border px-2 py-0.5 font-mono-data text-[11px] font-medium ${cls}`}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ATSDimensionRow({ dimension }: { dimension: ATSDimensionScore }) {
  return (
    <div className="py-3.5 first:pt-0 last:pb-0 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--color-ink)]">
          {dimension.name}{" "}
          <span className="font-mono-data text-[11px] font-normal text-[var(--color-muted)]">
            ({dimension.weight}% weight)
          </span>
        </span>
        <span className="font-mono-data text-[13px] font-semibold text-[var(--color-ink)]">
          {dimension.score}/100
        </span>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-[2px] border border-[var(--color-ink)] bg-[var(--color-paper)]">
        <div
          className="h-full transition-[width] duration-300"
          style={{
            width: `${dimension.score}%`,
            backgroundColor:
              dimension.score >= 75
                ? "var(--color-ok)"
                : dimension.score >= 50
                  ? "var(--color-info)"
                  : "var(--color-accent)",
          }}
        />
      </div>

      <p className="text-[12px] text-[var(--color-muted)]">{dimension.explanation}</p>

      {dimension.matched_evidence.length > 0 ? (
        <p className="font-mono-data text-[11px] text-[var(--color-ok)]">
          Matched: {dimension.matched_evidence.join(", ")}
        </p>
      ) : null}
      {dimension.missing_evidence.length > 0 ? (
        <p className="font-mono-data text-[11px] text-[var(--color-accent)]">
          Missing: {dimension.missing_evidence.join(", ")}
        </p>
      ) : null}
    </div>
  );
}
