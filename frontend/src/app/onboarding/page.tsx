"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { Skeleton } from "@/components/ui/Skeleton";
import { fetchMe, submitOnboarding } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import { CAREER_LEVELS, type CareerLevel } from "@/lib/types";

const LEVEL_DESCRIPTIONS: Record<CareerLevel, string> = {
  Fresher: "Student or recent graduate applying for internships or entry-level roles.",
  "Working Professional": "Currently employed and looking for a stronger role or promotion.",
  "Career Switcher": "Transitioning into a new function or industry using transferable evidence.",
  Experienced: "Senior, staff, or leadership candidate managing substantial work history.",
};

export default function OnboardingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [country, setCountry] = useState("India");
  const [language, setLanguage] = useState("en");
  const [careerLevel, setCareerLevel] = useState<CareerLevel>("Working Professional");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          router.replace("/login?next=/onboarding");
          return;
        }
        if (!active) return;

        setAccessToken(session.access_token);
        const me = await fetchMe(session.access_token);
        if (!active) return;

        if (me.onboarding_completed) {
          router.replace("/profile");
          return;
        }

        setFullName(me.full_name || "");
        if (me.country) setCountry(me.country);
        if (me.language) setLanguage(me.language);
        if (me.career_level) setCareerLevel(me.career_level);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load account details.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    setError(null);
    setSubmitting(true);
    try {
      await submitOnboarding(accessToken, {
        full_name: fullName.trim(),
        country: country.trim(),
        language: language.trim(),
        career_level: careerLevel,
      });
      router.push("/profile");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save onboarding details.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[540px]">
      <div className="mb-8">
        <p className="font-heading text-[16px] font-bold tracking-[0.04em] text-[var(--color-ink)]">
          TAILOR
        </p>
        <h1 className="font-heading mt-6 text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]">
          Set up your profile
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-[var(--color-muted)]">
          Tell us where you are in your career so resume parsing and interview prompts match your context.
        </p>
      </div>

      <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        {loading ? (
          <div className="space-y-4" aria-busy="true">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            {error ? <InlineError message={error} /> : null}

            <div>
              <label
                htmlFor="ob-name"
                className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
              >
                Full name
              </label>
              <input
                id="ob-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ob-country"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
                  Country
                </label>
                <input
                  id="ob-country"
                  type="text"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="h-10 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ob-language"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
                  Language
                </label>
                <select
                  id="ob-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="h-10 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="es">Spanish</option>
                  <option value="fr">French</option>
                  <option value="de">German</option>
                </select>
              </div>
            </div>

            <fieldset>
              <legend className="mb-2 block text-[13px] font-medium text-[var(--color-ink-secondary)]">
                Career level
              </legend>
              <div className="divide-y divide-[var(--color-border)] rounded-[6px] border border-[var(--color-border)]">
                {CAREER_LEVELS.map((level) => {
                  const selected = careerLevel === level;
                  return (
                    <label
                      key={level}
                      className={`flex cursor-pointer items-start gap-3 px-4 py-3 text-[13px] transition-colors ${
                        selected ? "bg-[var(--color-accent-soft)]" : "hover:bg-[var(--color-surface-subtle)]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="career_level"
                        value={level}
                        checked={selected}
                        onChange={() => setCareerLevel(level)}
                        className="mt-1 accent-[var(--color-accent)]"
                      />
                      <span>
                        <span className="block font-medium text-[var(--color-ink)]">{level}</span>
                        <span className="block text-[var(--color-muted)]">
                          {LEVEL_DESCRIPTIONS[level]}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Saving" : "Continue to Master Profile"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
