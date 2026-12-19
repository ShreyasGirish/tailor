"use client";

import { ArrowRight, CaretDown } from "@phosphor-icons/react";
import Link from "next/link";
import { useRef, useState } from "react";

type FeatureKey = "profile" | "ats" | "tailor" | "interview";

interface FeatureSpec {
  key: FeatureKey;
  num: string;
  label: string;
  title: string;
  summary: string;
  ctaLabel: string;
  ctaHref: string;
}

const FEATURES: readonly FeatureSpec[] = [
  {
    key: "profile",
    num: "01",
    label: "Master Profile & Parser",
    title: "Upload once, verify every uncertain field before saving",
    summary:
      "Parse a PDF or DOCX resume into structured sections. Uncertain dates, titles, or grades are flagged for your explicit approval before anything enters your Master Career Profile.",
    ctaLabel: "Try this feature",
    ctaHref: "/signup",
  },
  {
    key: "ats",
    num: "02",
    label: "JD Analyzer & ATS Score",
    title: "Score coverage with cited evidence from your record",
    summary:
      "Break any job description into mandatory vs. preferred skills, keywords, and structure checks. Missing requirements are flagged as gaps for you to supply—never silently invented.",
    ctaLabel: "Try this feature",
    ctaHref: "/signup",
  },
  {
    key: "tailor",
    num: "03",
    label: "Zero-Fabrication Tailor",
    title: "Tighten and reorder real bullets with inline diff review",
    summary:
      "Rewrite phrasing to match job terminology while preserving exact factual meaning. Review every change side-by-side and export clean, ATS-safe PDF or DOCX files.",
    ctaLabel: "Try this feature",
    ctaHref: "/signup",
  },
  {
    key: "interview",
    num: "04",
    label: "Interview Prep & Tracker",
    title: "Practice real questions and track every submitted role",
    summary:
      "Run technical, behavioral, or mock interviews anchored to your actual projects and roles, then track each application from Saved through Offer with its exact resume version.",
    ctaLabel: "Try this feature",
    ctaHref: "/signup",
  },
] as const;

export function WelcomeFeatureExplorer() {
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<FeatureKey>("tailor");
  const panelRef = useRef<HTMLDivElement>(null);

  const activeFeature = FEATURES.find((item) => item.key === activeKey) ?? FEATURES[0];

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      window.setTimeout(() => {
        panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 90);
    }
  }

  return (
    <section aria-label="Explore TAILOR features" className="mt-8 md:mt-10">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-controls="feature-explorer-panel"
        className="panel-dossier-interactive flex w-full items-center justify-between gap-4 px-5 py-4 text-left md:px-6"
      >
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="font-heading text-[18px] font-semibold tracking-[-0.015em] text-[var(--color-ink)]">
            Explore how TAILOR works
          </span>
          <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
            {open ? "4 modules open — click to collapse" : "4 modules — click to expand preview"}
          </span>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] text-[var(--color-ink)]"
        >
          <CaretDown
            size={16}
            weight="bold"
            style={{
              transform: open ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 220ms ease",
            }}
          />
        </span>
      </button>

      <div
        id="feature-explorer-panel"
        ref={panelRef}
        data-open={open}
        className="expand-panel"
      >
        <div className="expand-panel-inner">
          <div className="sheet-dossier mt-4 overflow-hidden">
            {/* Tab Bar */}
            <div
              role="tablist"
              aria-label="TAILOR modules"
              className="grid grid-cols-1 border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] sm:grid-cols-2 lg:grid-cols-4"
            >
              {FEATURES.map((feature, idx) => {
                const selected = feature.key === activeKey;
                return (
                  <button
                    key={feature.key}
                    type="button"
                    role="tab"
                    id={`tab-${feature.key}`}
                    aria-selected={selected}
                    aria-controls={`tabpanel-${feature.key}`}
                    onClick={() => setActiveKey(feature.key)}
                    className={`cursor-pointer px-4 py-3.5 text-left transition-colors ${
                      idx > 0 ? "border-t border-[var(--color-border)] sm:border-t-0" : ""
                    } ${idx % 2 === 1 ? "sm:border-l sm:border-[var(--color-border)]" : ""} ${
                      idx >= 2 ? "sm:border-t sm:border-[var(--color-border)] lg:border-t-0 lg:border-l" : ""
                    } ${
                      selected
                        ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-[inset_0_-3px_0_var(--color-accent)]"
                        : "text-[var(--color-muted)] hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-ink)]"
                    }`}
                  >
                    <span
                      className={`block font-mono-data text-[11px] font-semibold ${
                        selected ? "text-[var(--color-accent)]" : "text-[var(--color-muted)]"
                      }`}
                    >
                      {feature.num}
                    </span>
                    <span className="mt-0.5 block text-[13px] font-semibold leading-[18px]">
                      {feature.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Feature Panel */}
            <div
              role="tabpanel"
              id={`tabpanel-${activeFeature.key}`}
              aria-labelledby={`tab-${activeFeature.key}`}
              className="grid gap-8 p-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center md:p-8"
            >
              <div>
                <p className="font-mono-data text-[12px] font-semibold text-[var(--color-accent)]">
                  Module {activeFeature.num}
                </p>
                <h3 className="font-heading mt-2 text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[var(--color-ink)]">
                  {activeFeature.title}
                </h3>
                <p className="mt-3 max-w-[46ch] text-[14px] leading-[22px] text-[var(--color-ink-secondary)]">
                  {activeFeature.summary}
                </p>
                <div className="mt-6">
                  <Link href={activeFeature.ctaHref} className="btn-primary h-10 px-4 text-[13px]">
                    {activeFeature.ctaLabel}
                    <ArrowRight size={15} weight="bold" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* Domain-Specific Static Preview */}
              <div className="rounded-[6px] border-[1.5px] border-[var(--color-ink)] bg-[var(--color-paper)] p-5">
                {activeFeature.key === "profile" ? <ProfilePreview /> : null}
                {activeFeature.key === "ats" ? <AtsPreview /> : null}
                {activeFeature.key === "tailor" ? <TailorDiffPreview /> : null}
                {activeFeature.key === "interview" ? <InterviewPreview /> : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProfilePreview() {
  return (
    <div className="space-y-3 text-[13px]">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
        <span className="font-mono-data text-[11px] font-medium text-[var(--color-muted)]">
          resume_parser_draft.json
        </span>
        <span className="rounded-[4px] border border-[var(--color-error-border)] bg-[var(--color-error-surface)] px-2 py-0.5 font-mono-data text-[11px] font-medium text-[var(--color-error)]">
          1 flagged field
        </span>
      </div>
      <div className="divide-y divide-[var(--color-border)]">
        <div className="flex items-center justify-between py-2">
          <span className="font-semibold text-[var(--color-ink)]">experience[0].company</span>
          <span className="font-mono-data text-[12px] text-[var(--color-ok)]">Acme Corp (verified)</span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="font-semibold text-[var(--color-ink)]">experience[0].start_date</span>
          <span className="font-mono-data text-[12px] text-[var(--color-ok)]">2022-01 (verified)</span>
        </div>
        <div className="py-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--color-ink)]">education[0].end_date</span>
            <span className="font-mono-data text-[12px] text-[var(--color-error)]">2021? (low conf.)</span>
          </div>
          <p className="mt-1 text-[12px] text-[var(--color-muted)]">
            Awaiting user confirmation before committing to Master Profile.
          </p>
        </div>
      </div>
    </div>
  );
}

function AtsPreview() {
  return (
    <div className="space-y-3 text-[13px]">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
        <span className="font-mono-data text-[11px] font-medium text-[var(--color-muted)]">
          ATS compatibility check
        </span>
        <span className="rounded-[4px] border border-[var(--color-info-border)] bg-[var(--color-info-surface)] px-2 py-0.5 font-mono-data text-[11px] font-semibold text-[var(--color-info)]">
          Cited evidence
        </span>
      </div>
      <dl className="divide-y divide-[var(--color-border)]">
        <div className="flex items-center justify-between py-2">
          <dt className="text-[var(--color-ink)]">Mandatory skills matched</dt>
          <dd className="font-mono-data font-medium text-[var(--color-info)]">Python, FastAPI, SQL</dd>
        </div>
        <div className="flex items-center justify-between py-2">
          <dt className="text-[var(--color-ink)]">Section structure</dt>
          <dd className="font-mono-data font-medium text-[var(--color-ok)]">Single-column safe</dd>
        </div>
        <div className="flex items-center justify-between py-2">
          <dt className="text-[var(--color-ink)]">Missing requirement</dt>
          <dd className="font-mono-data font-medium text-[var(--color-accent)]">Kubernetes (flagged)</dd>
        </div>
      </dl>
    </div>
  );
}

function TailorDiffPreview() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2.5">
        <span className="font-mono-data text-[11px] font-medium text-[var(--color-muted)]">
          Master Profile -&gt; Tailored Draft
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-2 py-0.5 font-mono-data text-[11px] font-medium text-[var(--color-ok)]">
          <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-[1px] bg-[var(--color-ok)]" />
          0 fabricated claims
        </span>
      </div>
      <div>
        <p className="font-mono-data text-[11px] text-[var(--color-muted)]">Source bullet</p>
        <p className="mt-1 text-[13px] leading-[20px] text-[var(--color-ink-secondary)]">
          Built Python FastAPI endpoints for internal billing reports and added PostgreSQL indexes
          to speed up slow dashboard queries.
        </p>
      </div>
      <div className="border-t border-[var(--color-border)] pt-3">
        <p className="font-mono-data text-[11px] font-medium text-[var(--color-info)]">
          Tailored for Backend Engineer JD
        </p>
        <p className="mt-1 text-[13px] leading-[20px] text-[var(--color-ink)]">
          <mark className="rounded-[2px] bg-[var(--color-info-surface)] px-1 py-0.5 text-[var(--color-info)]">
            Engineered internal billing report APIs
          </mark>{" "}
          in Python and FastAPI, adding{" "}
          <mark className="rounded-[2px] bg-[var(--color-info-surface)] px-1 py-0.5 text-[var(--color-info)]">
            targeted PostgreSQL indexing
          </mark>{" "}
          to accelerate slow dashboard queries.
        </p>
      </div>
    </div>
  );
}

function InterviewPreview() {
  return (
    <div className="space-y-3 text-[13px]">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
        <span className="font-mono-data text-[11px] font-medium text-[var(--color-muted)]">
          Application &amp; prep record
        </span>
        <span className="font-mono-data text-[11px] font-medium text-[var(--color-ok)]">
          Status: Interview
        </span>
      </div>
      <div className="space-y-2">
        <p className="font-semibold text-[var(--color-ink)]">
          Prompt grounded in your FastAPI billing project:
        </p>
        <p className="text-[13px] leading-[20px] text-[var(--color-ink-secondary)]">
          Which PostgreSQL query patterns forced you to introduce new indexes, and how did you
          verify the dashboard latency improvement?
        </p>
      </div>
      <div className="border-t border-[var(--color-border)] pt-2.5 font-mono-data text-[11px] text-[var(--color-muted)]">
        Linked draft: backend-engineer-v2.pdf | Mode: Technical
      </div>
    </div>
  );
}
