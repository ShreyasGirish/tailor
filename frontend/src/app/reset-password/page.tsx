"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (resetError) {
        setError(resetError.message);
        return;
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send password reset email.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="mb-8">
        <Link
          href="/login"
          className="font-heading text-[16px] font-bold tracking-[0.04em] text-[var(--color-ink)]"
        >
          TAILOR
        </Link>
        <h1 className="font-heading mt-6 text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]">
          Reset password
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-[var(--color-muted)]">
          Enter your account email and we will send a recovery link.
        </p>
      </div>

      <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        {sent ? (
          <div className="space-y-3">
            <h2 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
              Reset link sent
            </h2>
            <p className="text-[14px] leading-[22px] text-[var(--color-muted)]">
              Check <span className="font-medium text-[var(--color-ink)]">{email}</span> for instructions to choose a new password.
            </p>
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-[6px] border border-[var(--color-border-strong)] px-3.5 text-[13px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
            >
              Return to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {error ? <InlineError message={error} /> : null}
            <div>
              <label
                htmlFor="reset-email"
                className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
              >
                Email
              </label>
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Sending link" : "Send reset link"}
            </button>
          </form>
        )}
      </div>

      <p className="mt-5 text-[13px] text-[var(--color-muted)]">
        <Link href="/login" className="font-medium text-[var(--color-accent)] hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
