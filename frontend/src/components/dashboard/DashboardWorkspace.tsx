"use client";

import {
  ArrowRight,
  Briefcase,
  CaretLeft,
  CaretRight,
  ChatCenteredText,
  FileText,
  User,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { TailorLogo } from "@/components/icons/TailorLogo";
import { InlineError } from "@/components/ui/InlineError";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  fetchApplications,
  fetchInterviewSessions,
  fetchMasterProfile,
  fetchMe,
  fetchResumes,
} from "@/lib/api";
import { getCached, setCached } from "@/lib/cache";
import { createClient } from "@/lib/supabase/client";
import type {
  ApplicationRecord,
  ATSAnalysisResult,
  InterviewSession,
  MasterProfile,
  ResumeRecord,
} from "@/lib/types";

function computeProfileCompleteness(master: MasterProfile): number {
  const p = master.profile;
  let score = 0;
  if (p.full_name && p.email) score += 15;
  if (p.headline || p.summary) score += 15;
  if (master.education.length > 0) score += 20;
  if (master.skills.length >= 3) score += 20;
  else if (master.skills.length > 0) score += 10;
  if (master.experience.length > 0 || master.projects.length > 0) score += 25;
  if (master.certifications.length > 0 || master.achievements.length > 0) score += 5;
  return Math.min(100, score);
}

function extractTailoredScore(resume: ResumeRecord): number | null {
  const parsed = resume.parsed_data as unknown as
    | { ats_analysis?: ATSAnalysisResult }
    | null;
  if (parsed && typeof parsed === "object" && parsed.ats_analysis) {
    return parsed.ats_analysis.overall_score;
  }
  return null;
}

export function DashboardWorkspace() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string>("");
  const [careerLevel, setCareerLevel] = useState<string | null>(null);
  const [master, setMaster] = useState<MasterProfile | null>(null);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [spotlightIdx, setSpotlightIdx] = useState(0);

  const hydrate = useCallback(async () => {
    const cachedMaster = getCached<MasterProfile>("profile:master");
    const cachedResumes = getCached<ResumeRecord[]>("profile:resumes");
    const cachedApps = getCached<ApplicationRecord[]>("applications:all");
    const cachedSessions = getCached<InterviewSession[]>("interviews:sessions");
    const cachedLevel = getCached<string | null>("profile:careerLevel");

    if (cachedMaster && cachedResumes && cachedApps && cachedSessions) {
      setMaster(cachedMaster);
      setFullName(cachedMaster.profile.full_name || "");
      setResumes(cachedResumes);
      setApplications(cachedApps);
      setSessions(cachedSessions);
      if (cachedLevel !== null) setCareerLevel(cachedLevel);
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
        router.replace("/login?next=/dashboard");
        return;
      }

      const [me, profileData, resumeRows, appRows, sessionRows] = await Promise.all([
        fetchMe(session.access_token),
        fetchMasterProfile(session.access_token),
        fetchResumes(session.access_token),
        fetchApplications(session.access_token),
        fetchInterviewSessions(session.access_token),
      ]);

      if (!me.onboarding_completed) {
        router.replace("/onboarding");
        return;
      }

      setFullName(profileData.profile.full_name || me.full_name || "");
      setCareerLevel(me.career_level);
      setCached("profile:careerLevel", me.career_level);

      setMaster(profileData);
      setCached("profile:master", profileData);

      setResumes(resumeRows);
      setCached("profile:resumes", resumeRows);

      setApplications(appRows);
      setCached("applications:all", appRows);

      setSessions(sessionRows);
      setCached("interviews:sessions", sessionRows);
    } catch (err) {
      if (!cachedMaster) {
        setError(err instanceof Error ? err.message : "Could not load your dashboard.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (loading) {
    return (
      <div className="space-y-8" aria-busy="true">
        <div className="space-y-2 border-b border-[var(--color-border)] pb-6">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    );
  }

  const firstName = fullName.trim().split(/\s+/)[0] || "";
  const profilePct = master ? computeProfileCompleteness(master) : 0;
  const tailoredResumes = resumes.filter((r) => r.kind === "tailored");
  const activeApps = applications.filter(
    (a) => a.status !== "Rejected" && a.status !== "Withdrawn"
  );
  const latestVerdictSession = sessions.find((s) => s.verdict != null) ?? null;

  return (
    <div className="space-y-8">
      {/* 1. Top Editorial Hero Split (2-column, compact) */}
      <section
        aria-label="Dashboard overview"
        className="grid items-center gap-8 border-b border-[var(--color-border)] pb-8 lg:grid-cols-[1.05fr_0.95fr]"
      >
        <div>
          <div className="mb-3 inline-flex items-center gap-2">
            <TailorLogo className="h-7 w-auto" />
            <span className="font-mono-data text-[11px] font-semibold tracking-[0.06em] text-[var(--color-muted)]">
              CAREER WORKSPACE
            </span>
          </div>

          <h1 className="font-heading text-[clamp(28px,3.2vw,38px)] leading-[1.1] font-semibold tracking-[-0.025em] text-[var(--color-ink)]">
            {firstName ? `Welcome back, ${firstName}.` : "Welcome back."}
          </h1>

          <p className="mt-2.5 max-w-[46ch] text-[15px] leading-[23px] text-[var(--color-ink-secondary)]">
            One verified record. Tailored for every role.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link href="/job-tailor" className="btn-primary h-10 px-4 text-[13px]">
              <FileText size={15} weight="bold" aria-hidden="true" />
              Tailor for a New Job
            </Link>
            <Link href="/interview-prep" className="btn-secondary h-10 px-4 text-[13px]">
              <ChatCenteredText size={15} weight="bold" aria-hidden="true" />
              Practice with Dexter
            </Link>
            <Link href="/profile" className="btn-secondary h-10 px-4 text-[13px]">
              <User size={15} weight="bold" aria-hidden="true" />
              Master Profile
            </Link>
          </div>
        </div>

        {/* Right: Compact 3-Slide Interactive Spotlight Carousel */}
        <aside
          aria-label="TAILOR workflow spotlight"
          className="panel-dossier overflow-hidden"
        >
          <div className="flex items-center justify-between border-b-[1.5px] border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] px-4 py-2.5">
            <span className="font-mono-data text-[11px] font-semibold text-[var(--color-ink)]">
              {spotlightIdx === 0
                ? "01 · Zero-Fabrication Tailoring"
                : spotlightIdx === 1
                  ? "02 · Voice-First Mock Interviews"
                  : spotlightIdx === 2
                    ? "03 · 3-Step Workflow"
                    : "04 · 1-Click Outreach Kit"}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous spotlight slide"
                onClick={() => setSpotlightIdx((prev) => (prev + 3) % 4)}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-paper)]"
              >
                <CaretLeft size={12} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next spotlight slide"
                onClick={() => setSpotlightIdx((prev) => (prev + 1) % 4)}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-paper)]"
              >
                <CaretRight size={12} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="min-h-[158px] p-4">
            {spotlightIdx === 0 ? (
              <div className="space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                    Inline diff preview
                  </span>
                  <span className="rounded-[3px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-[var(--color-ok)]">
                    0 fabricated claims
                  </span>
                </div>
                <p className="text-[12px] text-[var(--color-muted)]">
                  Original: Built Python endpoints and added PostgreSQL indexes.
                </p>
                <p className="leading-[20px] text-[var(--color-ink)]">
                  <mark className="rounded-[2px] bg-[var(--color-info-surface)] px-1 py-0.5 text-[var(--color-info)]">
                    Engineered RESTful Python APIs
                  </mark>{" "}
                  with targeted{" "}
                  <mark className="rounded-[2px] bg-[var(--color-info-surface)] px-1 py-0.5 text-[var(--color-info)]">
                    PostgreSQL indexing
                  </mark>{" "}
                  to speed up queries.
                </p>
              </div>
            ) : spotlightIdx === 1 ? (
              <div className="space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[11px] font-semibold text-[var(--color-ink)]">
                    Dexter · Senior Hiring Manager
                  </span>
                  <span className="rounded-[3px] border border-[var(--color-info-border)] bg-[var(--color-info-surface)] px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-[var(--color-info)]">
                    Interview Ready · 78%
                  </span>
                </div>
                <p className="leading-[20px] text-[var(--color-ink-secondary)]">
                  Choose Full Mock, Resume Prep, HR/Behavioral, or Technical rounds. Answer by
                  voice with live mic monitoring and receive scored feedback.
                </p>
                <Link
                  href="/interview-prep"
                  className="inline-flex items-center gap-1 font-mono-data text-[11px] font-semibold text-[var(--color-accent)] hover:underline"
                >
                  Open Mock Studio →
                </Link>
              </div>
            ) : spotlightIdx === 2 ? (
              <ol className="space-y-2 text-[13px]">
                <li className="flex items-baseline gap-2.5">
                  <span className="font-mono-data text-[11px] font-semibold text-[var(--color-accent)]">
                    01
                  </span>
                  <span className="text-[var(--color-ink)]">
                    <strong>Verify Profile</strong> — approve extracted skills, dates, and projects.
                  </span>
                </li>
                <li className="flex items-baseline gap-2.5">
                  <span className="font-mono-data text-[11px] font-semibold text-[var(--color-accent)]">
                    02
                  </span>
                  <span className="text-[var(--color-ink)]">
                    <strong>Tailor &amp; Check ATS</strong> — compare Before → After score &amp; export PDF/DOCX.
                  </span>
                </li>
                <li className="flex items-baseline gap-2.5">
                  <span className="font-mono-data text-[11px] font-semibold text-[var(--color-accent)]">
                    03
                  </span>
                  <span className="text-[var(--color-ink)]">
                    <strong>Practice with Dexter</strong> — run role-calibrated voice mock interviews.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[11px] font-semibold text-[var(--color-ink)]">
                    LinkedIn DM + Cold Email
                  </span>
                  <span className="rounded-[3px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-[var(--color-ok)]">
                    1-Click Copy
                  </span>
                </div>
                <p className="leading-[20px] text-[var(--color-ink-secondary)]">
                  Generate zero-fabrication LinkedIn referral DMs and tailored cold emails directly
                  from your matched JD skills.
                </p>
                <Link
                  href="/job-tailor"
                  className="inline-flex items-center gap-1 font-mono-data text-[11px] font-semibold text-[var(--color-accent)] hover:underline"
                >
                  Open Job Tailor →
                </Link>
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-paper)] py-2">
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Show spotlight slide ${idx + 1}`}
                aria-pressed={spotlightIdx === idx}
                onClick={() => setSpotlightIdx(idx)}
                className={`h-2 cursor-pointer rounded-full transition-all ${
                  spotlightIdx === idx
                    ? "w-5 bg-[var(--color-accent)]"
                    : "w-2 bg-[var(--color-border-strong)]/40 hover:bg-[var(--color-border-strong)]"
                }`}
              />
            ))}
          </div>
        </aside>
      </section>

      {error ? <InlineError message={error} onRetry={() => void hydrate()} /> : null}

      {/* At-a-glance status row */}
      <section
        aria-label="Workspace metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Link
          href="/profile"
          className="sheet-dossier block p-5 transition-colors hover:bg-[var(--color-surface-subtle)]"
        >
          <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
            Master Profile
          </p>
          <p className="mt-2 font-sans text-[30px] leading-[32px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--color-ink)]">
            {profilePct}%
          </p>
          <p className="mt-1 text-[12px] text-[var(--color-muted)]">
            {profilePct === 100 ? "Profile complete" : "Add sections to strengthen"}
          </p>
        </Link>

        <Link
          href="/job-tailor"
          className="sheet-dossier block p-5 transition-colors hover:bg-[var(--color-surface-subtle)]"
        >
          <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
            Tailored Resumes
          </p>
          <p className="mt-2 font-sans text-[30px] leading-[32px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--color-ink)]">
            {tailoredResumes.length}
          </p>
          <p className="mt-1 text-[12px] text-[var(--color-muted)]">
            Role-specific drafts saved
          </p>
        </Link>

        <Link
          href="/applications"
          className="sheet-dossier block p-5 transition-colors hover:bg-[var(--color-surface-subtle)]"
        >
          <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
            Active Applications
          </p>
          <p className="mt-2 font-sans text-[30px] leading-[32px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--color-ink)]">
            {activeApps.length}
          </p>
          <p className="mt-1 text-[12px] text-[var(--color-muted)]">
            {applications.length} total tracked
          </p>
        </Link>

        <Link
          href="/interview-prep"
          className="sheet-dossier block p-5 transition-colors hover:bg-[var(--color-surface-subtle)]"
        >
          <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
            Mock Readiness
          </p>
          <p className="mt-2 font-sans text-[30px] leading-[32px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--color-ink)]">
            {latestVerdictSession?.verdict
              ? `${latestVerdictSession.verdict.readiness_score}%`
              : "—"}
          </p>
          <p className="mt-1 text-[12px] text-[var(--color-muted)]">
            {latestVerdictSession?.verdict
              ? latestVerdictSession.verdict.verdict
              : "Run a mock with Dexter"}
          </p>
        </Link>
      </section>

      {/* Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Tailored Resumes */}
        <section className="sheet-dossier overflow-hidden" aria-labelledby="recent-resumes-h">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-5 py-3">
            <h2
              id="recent-resumes-h"
              className="font-mono-data text-[12px] font-semibold text-[var(--color-ink)]"
            >
              Recent tailored resumes
            </h2>
            <Link
              href="/job-tailor"
              className="inline-flex items-center gap-1 font-mono-data text-[11px] font-medium text-[var(--color-accent)] hover:underline"
            >
              Open Job Tailor
              <ArrowRight size={12} weight="bold" aria-hidden="true" />
            </Link>
          </div>

          {tailoredResumes.length === 0 ? (
            <div className="p-6 text-[13px] text-[var(--color-muted)]">
              <p>No tailored resumes yet.</p>
              <Link
                href="/job-tailor"
                className="mt-2 inline-block font-semibold text-[var(--color-accent)] underline underline-offset-4"
              >
                Analyze your first job description →
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {tailoredResumes.slice(0, 5).map((item) => {
                const atsScore = extractTailoredScore(item);
                return (
                  <li key={item.id}>
                    <Link
                      href="/job-tailor"
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--color-surface-subtle)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[var(--color-ink)]">
                          {item.title}
                        </p>
                        <p className="font-mono-data text-[11px] text-[var(--color-muted)]">
                          Tailored draft
                        </p>
                      </div>
                      {atsScore !== null ? (
                        <span className="shrink-0 rounded-[4px] border border-[var(--color-info-border)] bg-[var(--color-info-surface)] px-2 py-0.5 font-mono-data text-[11px] font-semibold text-[var(--color-info)]">
                          ATS {atsScore}/100
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Recent Applications */}
        <section className="sheet-dossier overflow-hidden" aria-labelledby="recent-apps-h">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-5 py-3">
            <h2
              id="recent-apps-h"
              className="font-mono-data text-[12px] font-semibold text-[var(--color-ink)]"
            >
              Recent applications
            </h2>
            <Link
              href="/applications"
              className="inline-flex items-center gap-1 font-mono-data text-[11px] font-medium text-[var(--color-accent)] hover:underline"
            >
              Open Tracker
              <ArrowRight size={12} weight="bold" aria-hidden="true" />
            </Link>
          </div>

          {applications.length === 0 ? (
            <div className="p-6 text-[13px] text-[var(--color-muted)]">
              <p>No tracked applications yet.</p>
              <Link
                href="/applications"
                className="mt-2 inline-block font-semibold text-[var(--color-accent)] underline underline-offset-4"
              >
                Track your first application →
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {applications.slice(0, 5).map((app) => (
                <li key={app.id}>
                  <Link
                    href="/applications"
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--color-surface-subtle)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[var(--color-ink)]">
                        {app.job_title}
                      </p>
                      <p className="flex items-center gap-1.5 text-[12px] text-[var(--color-muted)]">
                        <Briefcase size={12} aria-hidden="true" />
                        <span className="truncate">{app.company}</span>
                      </p>
                    </div>
                    <span className="shrink-0 rounded-[4px] border border-[var(--color-border)] bg-[var(--color-paper)] px-2 py-0.5 font-mono-data text-[11px] font-medium text-[var(--color-ink)]">
                      {app.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
