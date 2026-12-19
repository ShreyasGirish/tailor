"use client";

import { GoogleLogo } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSignup(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        },
      });
      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        router.push("/onboarding");
        router.refresh();
      } else {
        setConfirmationSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignup() {
    setError(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setSubmitting(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Google sign-in.");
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
          Create your account
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-[var(--color-muted)]">
          Build one verified career profile with strict per-user data isolation.
        </p>
      </div>

      <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        {confirmationSent ? (
          <div className="space-y-3">
            <h2 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
              Check your email
            </h2>
            <p className="text-[14px] leading-[22px] text-[var(--color-muted)]">
              We sent a confirmation link to <span className="font-medium text-[var(--color-ink)]">{email}</span>. Open the link to verify your address and continue onboarding.
            </p>
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-[6px] border border-[var(--color-border-strong)] px-3.5 text-[13px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
            >
              Return to sign in
            </Link>
          </div>
        ) : (
          <>
            {error ? (
              <div className="mb-5">
                <InlineError message={error} />
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => void handleGoogleSignup()}
              disabled={submitting}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <GoogleLogo size={16} weight="bold" aria-hidden="true" />
              Continue with Google
            </button>

            <div className="my-5 flex items-center gap-3 text-[12px] text-[var(--color-muted)]">
              <div className="h-px flex-1 bg-[var(--color-border)]" />
              <span>or</span>
              <div className="h-px flex-1 bg-[var(--color-border)]" />
            </div>

            <form onSubmit={(e) => void handleSignup(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="signup-name"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
                  Full name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
                  Email
                </label>
                <input
                  id="signup-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-10 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                >
                  Password
                </label>
                <input
                  id="signup-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
                <p className="mt-1 text-[12px] text-[var(--color-muted)]">Minimum 8 characters.</p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Creating account" : "Create account"}
              </button>
            </form>
          </>
        )}
      </div>

      <p className="mt-5 text-[13px] text-[var(--color-muted)]">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-[var(--color-accent)] hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
