"use client";

import { CaretUp } from "@phosphor-icons/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { TailorLogo } from "@/components/icons/TailorLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const SESSION_KEY = "tailor_welcome_dismissed";

const CURTAIN_STATS = [
  {
    value: "97.8%",
    label: "of Fortune 500 companies filter resumes with an ATS",
    source: "Jobscan",
  },
  {
    value: "~3%",
    label: "average cold application-to-interview conversion rate",
    source: "Hiring benchmark",
  },
  {
    value: "86%",
    label: "of HR teams have caught fabricated claims on resumes",
    source: "2026 Resume Report",
  },
] as const;

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Verify Master Profile",
    detail:
      "Upload a PDF or DOCX resume or add entries manually. Every uncertain date, title, or grade is flagged for your approval before saving.",
  },
  {
    num: "02",
    title: "Analyze Job Description",
    detail:
      "Extract mandatory requirements, preferred skills, and keywords while surfacing exact gaps against your verified profile.",
  },
  {
    num: "03",
    title: "Tailor, Outreach & Prepare",
    detail:
      "Tighten real bullets with cited ATS coverage, export PDF/DOCX, generate 1-click Outreach Kit DMs & cover notes, and practice with Dexter.",
  },
] as const;

const COMPARISON_ROWS = [
  {
    dimension: "Where it works",
    generic: "Trapped inside a single job board or generic template",
    tailor: "Works everywhere: LinkedIn, Workday, Greenhouse, Lever, and direct referrals",
  },
  {
    dimension: "Application control",
    generic: "Auto-apply spam that blasts unreviewed drafts",
    tailor: "Zero auto-apply spam — you approve every tailored line before applying",
  },
  {
    dimension: "Source of truth",
    generic: "Rewrites blindly from a single PDF",
    tailor: "One verified Master Career Profile",
  },
  {
    dimension: "Accuracy",
    generic: "Invents metrics and skills you don't have",
    tailor: "Zero-fabrication engine (flags missing gaps honestly)",
  },
  {
    dimension: "ATS Scoring",
    generic: "Black-box arbitrary score",
    tailor: "Transparent, cited keyword & skill evidence",
  },
  {
    dimension: "Interview readiness",
    generic: "Stops at the resume PDF",
    tailor: "End-to-end: Profile → Tailor → ATS → Practice with Dexter → Tracker",
  },
] as const;

export function WelcomeCurtainLanding() {
  const [dismissed, setDismissed] = useState(false);
  const [skipTransition, setSkipTransition] = useState(false);
  const touchStartY = useRef<number | null>(null);

  // Restore session dismissal after mount without SSR hydration mismatch.
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_KEY) === "1") {
        setSkipTransition(true);
        setDismissed(true);
      }
    } catch {
      // Ignore storage access errors in restricted privacy contexts.
    }
  }, []);

  const dismissCurtain = useCallback(() => {
    setSkipTransition(false);
    setDismissed(true);
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const replayWelcome = useCallback(() => {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage access errors.
    }
    window.scrollTo({ top: 0, behavior: "auto" });
    setSkipTransition(false);
    setDismissed(false);
  }, []);

  // Lock page scrolling while the curtain is down so zero scrollbars peek through.
  useEffect(() => {
    if (dismissed) {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
      return;
    }

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [dismissed]);

  // Listen for wheel down, swipe up, Enter, or Space while the curtain is visible.
  useEffect(() => {
    if (dismissed) return;

    function handleWheel(event: WheelEvent) {
      if (event.deltaY > 12) {
        dismissCurtain();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Enter" || event.key === " ") {
        const activeTag = document.activeElement?.tagName.toLowerCase();
        if (activeTag === "a" || activeTag === "button") return;
        event.preventDefault();
        dismissCurtain();
      }
    }

    function handleTouchStart(event: TouchEvent) {
      touchStartY.current = event.touches[0]?.clientY ?? null;
    }

    function handleTouchEnd(event: TouchEvent) {
      if (touchStartY.current === null) return;
      const endY = event.changedTouches[0]?.clientY ?? touchStartY.current;
      if (touchStartY.current - endY > 40) {
        dismissCurtain();
      }
      touchStartY.current = null;
    }

    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [dismissed, dismissCurtain]);

  return (
    <div className="relative min-h-dvh bg-[var(--color-paper)] text-[var(--color-ink)]">
      {/* ==================================================================
          STAGE 1 — Full-Viewport Matte Obsidian Welcome Curtain
         ================================================================== */}
      <div
        role="region"
        aria-label="TAILOR welcome screen"
        aria-hidden={dismissed}
        data-dismissed={dismissed}
        className={`fixed inset-0 z-50 flex h-dvh w-full flex-col justify-between overflow-hidden bg-[#121211] text-[#F4EFE6] ${
          dismissed ? "pointer-events-none" : "pointer-events-auto"
        }`}
        style={{
          transform: dismissed ? "translateY(-100%)" : "translateY(0%)",
          transition: skipTransition
            ? "none"
            : "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "transform",
        }}
      >
        {/* Curtain Top Bar */}
        <div className="border-b border-[#292524]">
          <div className="mx-auto flex h-16 w-full max-w-[1160px] items-center justify-between px-5 md:px-10">
            <span className="inline-flex items-center gap-2.5 font-heading text-[22px] font-bold tracking-[-0.02em] text-[#F4EFE6]">
              <TailorLogo className="h-8 w-auto" />
              <span>TAILOR</span>
            </span>
            <span className="font-mono-data text-[11px] font-medium tracking-[0.08em] text-[#A8A29E]">
              AI CAREER COPILOT
            </span>
          </div>
        </div>

        {/* Curtain Center Hook + Stats */}
        <div className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col justify-center px-5 py-6 md:px-10">
          <div className="max-w-[780px]">
            <h1 className="font-heading text-[clamp(36px,5.8vw,68px)] leading-[1.04] font-semibold tracking-[-0.025em] text-[#F4EFE6]">
              Your career isn&apos;t a template.
            </h1>
            <p className="mt-5 max-w-[56ch] text-[16px] leading-[26px] text-[#A8A29E] md:text-[18px] md:leading-[29px]">
              Most resumes fail before a human ever reads them. Most AI tools fix that by making
              things up. TAILOR does neither.
            </p>
          </div>

          <dl className="mt-10 grid divide-y divide-[#292524] border-y border-[#292524] md:mt-12 md:grid-cols-3 md:divide-x md:divide-y-0">
            {CURTAIN_STATS.map((stat, idx) => (
              <div
                key={stat.value}
                className={`py-4 md:py-5 ${
                  idx === 0 ? "md:pr-8" : idx === 1 ? "md:px-8" : "md:pl-8"
                }`}
              >
                <dt className="font-sans text-[28px] leading-[34px] font-semibold tracking-[-0.03em] tabular-nums text-[#F4EFE6] md:text-[34px] md:leading-[40px]">
                  {stat.value}
                </dt>
                <dd className="mt-1 text-[13px] leading-[19px] text-[#D6D3D1] md:text-[14px]">
                  {stat.label}
                </dd>
                <dd className="mt-1.5 font-mono-data text-[11px] text-[#A8A29E]">
                  {stat.source}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Curtain Bottom Slide-Up Trigger */}
        <div className="border-t border-[#292524]">
          <div className="mx-auto flex w-full max-w-[1160px] flex-col items-center gap-2 px-5 py-5 md:py-6">
            <button
              type="button"
              onClick={dismissCurtain}
              tabIndex={dismissed ? -1 : 0}
              className="group inline-flex h-11 cursor-pointer items-center gap-2 rounded-[4px] bg-[#EA580C] px-6 text-[14px] font-semibold text-[#FFFDF8] transition-[transform,background-color] duration-150 hover:bg-[#DC2626] active:translate-y-[1px] active:bg-[#C2410C]"
            >
              <CaretUp size={16} weight="bold" aria-hidden="true" />
              Enter TAILOR
            </button>
            <span className="font-mono-data text-[11px] text-[#A8A29E]">
              Click, scroll, or press Enter
            </span>
          </div>
        </div>
      </div>

      {/* ==================================================================
          STAGE 2 — Warm Print Dossier Main Landing Page
         ================================================================== */}
      <header className="sticky top-0 z-30 border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface)]">
        <div className="mx-auto flex h-16 w-full max-w-[1160px] items-center justify-between px-5 md:px-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-heading text-[22px] font-bold tracking-[-0.02em] text-[var(--color-ink)]"
          >
            <TailorLogo className="h-8 w-auto" />
            <span>TAILOR</span>
          </Link>

          <nav aria-label="Account actions" className="flex items-center gap-2.5 sm:gap-3">
            <ThemeToggle />
            <Link href="/login" className="btn-secondary h-9 px-3.5 text-[13px]">
              Sign in
            </Link>
            <Link href="/signup" className="btn-primary h-9 px-3.5 text-[13px]">
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1160px] px-5 py-12 md:px-10 md:py-16">
        {/* 2. Hero Section + Live Dossier Diff Preview */}
        <section
          aria-labelledby="dossier-hero-heading"
          className="grid items-start gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12"
        >
          <div className="max-w-[580px] pt-1">
            <h2
              id="dossier-hero-heading"
              className="font-heading text-[clamp(34px,4.2vw,52px)] leading-[1.07] font-semibold tracking-[-0.025em] text-[var(--color-ink)]"
            >
              One verified record. Tailored for every role.
            </h2>

            <p className="mt-5 max-w-[54ch] text-[16px] leading-[26px] text-[var(--color-ink-secondary)]">
              Built for freshers, working professionals, career switchers, and senior candidates.
              Keep one verified Master Career Profile, approve every tailored line for LinkedIn,
              Workday, Greenhouse, Lever, or direct referrals, and practice with Dexter for the
              actual interview — with zero auto-apply spam.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/signup" className="btn-primary h-11 px-5 text-[14px]">
                Create your Master Profile
              </Link>
              <Link href="/login" className="btn-secondary h-11 px-5 text-[14px]">
                Sign in
              </Link>
            </div>
          </div>

          <aside
            aria-label="Resume tailoring preview"
            className="panel-dossier overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] px-5 py-3">
              <span className="font-mono-data text-[12px] font-medium text-[var(--color-ink)]">
                Resume Tailoring Preview
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-2 py-0.5 font-mono-data text-[11px] font-medium text-[var(--color-ok)]">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-[1px] bg-[var(--color-ok)]"
                />
                0 fabricated claims
              </span>
            </div>

            <div className="divide-y divide-[var(--color-border)] px-5">
              <div className="py-5">
                <p className="font-mono-data text-[11px] font-medium text-[var(--color-muted)]">
                  Master Profile bullet (verified)
                </p>
                <p className="mt-2 text-[14px] leading-[22px] text-[var(--color-ink-secondary)]">
                  Built Python FastAPI endpoints for internal billing reports and added PostgreSQL
                  indexes to speed up slow dashboard queries.
                </p>
              </div>

              <div className="py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono-data text-[11px] font-medium text-[var(--color-info)]">
                    Tailored for Backend Engineer JD
                  </p>
                  <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                    inline diff
                  </span>
                </div>

                <p className="mt-2 text-[14px] leading-[22px] text-[var(--color-ink)]">
                  <mark className="rounded-[2px] bg-[var(--color-info-surface)] px-1 py-0.5 text-[var(--color-info)]">
                    Engineered internal billing report APIs
                  </mark>{" "}
                  in Python and FastAPI, adding{" "}
                  <mark className="rounded-[2px] bg-[var(--color-info-surface)] px-1 py-0.5 text-[var(--color-info)]">
                    targeted PostgreSQL indexing
                  </mark>{" "}
                  to accelerate slow dashboard queries.
                </p>

                <div className="mt-4 flex flex-col gap-1.5 border-t border-[var(--color-border)] pt-3 font-mono-data text-[11px]">
                  <span className="text-[var(--color-info)]">
                    Matched: Python, FastAPI, PostgreSQL
                  </span>
                  <span className="text-[var(--color-accent)]">
                    Missing: Kubernetes (flagged)
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </section>

        {/* 3. How It Works (3 Crisp Steps) */}
        <section aria-labelledby="how-heading" className="mt-16 md:mt-20">
          <h2
            id="how-heading"
            className="font-heading text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]"
          >
            How it works
          </h2>

          <ol className="mt-6 grid gap-8 border-y-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface)] px-6 py-7 md:grid-cols-3 md:gap-0 md:divide-x md:divide-[var(--color-border)] md:px-0">
            {WORKFLOW_STEPS.map((step) => (
              <li key={step.num} className="md:px-7">
                <p className="font-mono-data text-[12px] font-semibold text-[var(--color-accent)]">
                  {step.num}
                </p>
                <h3 className="font-heading mt-2 text-[20px] leading-[26px] font-semibold tracking-[-0.015em] text-[var(--color-ink)]">
                  {step.title}
                </h3>
                <p className="mt-2 max-w-[36ch] text-[14px] leading-[22px] text-[var(--color-muted)]">
                  {step.detail}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* 4. Why TAILOR Is Different (Comparison Table) */}
        <section aria-labelledby="compare-heading" className="mt-16 md:mt-20">
          <h2
            id="compare-heading"
            className="font-heading text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]"
          >
            Why TAILOR is different
          </h2>

          <div className="sheet-dossier mt-6 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[14px] leading-[21px]">
              <thead>
                <tr className="border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)]">
                  <th scope="col" className="w-[20%] px-5 py-3.5 text-[13px] font-semibold text-[var(--color-ink)]">
                    Feature
                  </th>
                  <th scope="col" className="w-[38%] border-l border-[var(--color-border)] px-5 py-3.5 text-[13px] font-semibold text-[var(--color-muted)]">
                    Generic AI &amp; Auto-Apply Bots
                  </th>
                  <th scope="col" className="w-[42%] border-l border-[var(--color-border)] bg-[var(--color-accent-soft)] px-5 py-3.5 text-[13px] font-semibold text-[var(--color-ink)]">
                    TAILOR
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row" className="px-5 py-4 font-mono-data text-[12px] font-medium text-[var(--color-muted)]">
                      {row.dimension}
                    </th>
                    <td className="border-l border-[var(--color-border)] px-5 py-4 text-[var(--color-ink-secondary)]">
                      {row.generic}
                    </td>
                    <td className="border-l border-[var(--color-border)] bg-[var(--color-accent-soft)]/50 px-5 py-4 font-semibold text-[var(--color-ink)]">
                      {row.tailor}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. Final Conversion Band */}
        <section
          aria-labelledby="cta-heading"
          className="panel-dossier mt-16 flex flex-col items-start justify-between gap-6 px-6 py-8 md:mt-20 md:flex-row md:items-center md:px-8"
        >
          <div className="max-w-[54ch]">
            <h2
              id="cta-heading"
              className="font-heading text-[26px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]"
            >
              Build your career profile once.
            </h2>
            <p className="mt-2 text-[14px] leading-[22px] text-[var(--color-muted)]">
              Start by uploading your existing PDF or DOCX resume and approving every extracted line.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/signup" className="btn-primary h-11 px-5 text-[14px]">
              Create account
            </Link>
            <Link href="/login" className="btn-secondary h-11 px-5 text-[14px]">
              Sign in
            </Link>
          </div>
        </section>
      </main>

      {/* Subtle Production Footer with Replay Welcome */}
      <footer className="border-t-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-5 text-[12px] text-[var(--color-muted)] md:px-10">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-heading text-[14px] font-bold text-[var(--color-ink)]">
              TAILOR
            </span>
            <span className="font-mono-data text-[11px]">
              Your AI career copilot
            </span>
          </div>
          <button
            type="button"
            onClick={replayWelcome}
            className="cursor-pointer font-mono-data text-[11px] font-medium text-[var(--color-ink-secondary)] underline underline-offset-4 transition-colors hover:text-[var(--color-accent)]"
          >
            Replay welcome
          </button>
        </div>
      </footer>
    </div>
  );
}
