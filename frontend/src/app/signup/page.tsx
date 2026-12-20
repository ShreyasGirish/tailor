"use client";

import { GoogleLogo } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { TailorLogo } from "@/components/icons/TailorLogo";
import { InlineError } from "@/components/ui/InlineError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TailorLoader } from "@/components/ui/TailorLoader";
import { createClient, isGoogleProviderEnabled } from "@/lib/supabase/client";
import { formatAuthError } from "@/lib/supabase/errors";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthPending, setOauthPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const busy = submitting || oauthPending;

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
        setError(formatAuthError(signUpError, "Could not create account."));
        return;
      }

      if (data.session) {
        router.push("/onboarding");
        router.refresh();
      } else {
        setConfirmationSent(true);
      }
    } catch (err) {
      setError(formatAuthError(err, "Could not create account."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignup() {
    setError(null);
    setOauthPending(true);
    try {
      const googleEnabled = await isGoogleProviderEnabled();
      if (googleEnabled === false) {
        setError(
          "Google sign-in is not enabled in Supabase yet. Enable Google under Authentication → Providers, or create an account with email and password."
        );
        return;
      }

      const supabase = createClient();
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          skipBrowserRedirect: true,
        },
      });
      if (oauthError) {
        setError(formatAuthError(oauthError, "Could not start Google sign-in."));
        return;
      }
      if (!data?.url) {
        setError("Google sign-in did not return a redirect URL.");
        return;
      }
      window.location.assign(data.url);
    } catch (err) {
      setError(formatAuthError(err, "Could not start Google sign-in."));
    } finally {
      setOauthPending(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[430px]">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-heading text-[20px] font-bold tracking-[-0.02em] text-[var(--color-ink)]"
        >
          <TailorLogo className="h-8 w-auto" />
          <span>TAILOR</span>
        </Link>
        <h1 className="font-heading mt-4 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]">
          Create your account
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-[var(--color-muted)]">
          Build one verified career profile with strict per-user data isolation.
        </p>
      </div>

      <div className="panel-dossier p-6">
        {confirmationSent ? (
          <div className="space-y-3">
            <h2 className="font-heading text-[18px] font-semibold text-[var(--color-ink)]">
              Check your email
            </h2>
            <p className="text-[14px] leading-[22px] text-[var(--color-muted)]">
              We sent a confirmation link to{" "}
              <span className="font-semibold text-[var(--color-ink)]">{email}</span>. Open the link
              to verify your address and continue onboarding.
            </p>
            <Link href="/login" className="btn-secondary h-9 px-3.5 text-[13px]">
              Return to sign in
            </Link>
          </div>
        ) : (
          <>
            {error ? (
              <div className="mb-4">
                <InlineError message={error} />
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => void handleGoogleSignup()}
              disabled={busy}
              className="btn-secondary h-10 w-full px-4 text-[13px]"
            >
              <GoogleLogo size={16} weight="bold" aria-hidden="true" />
              {oauthPending ? "Checking Google sign-in" : "Continue with Google"}
            </button>

            <div className="my-4 flex items-center gap-3 font-mono-data text-[11px] text-[var(--color-muted)]">
              <div className="h-px flex-1 bg-[var(--color-border)]" />
              <span>or</span>
              <div className="h-px flex-1 bg-[var(--color-border)]" />
            </div>

            <form onSubmit={(e) => void handleSignup(e)} className="space-y-3.5">
              <div>
                <label
                  htmlFor="signup-name"
                  className="mb-1 block text-[13px] font-semibold text-[var(--color-ink)]"
                >
                  Full name
                </label>
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="input-dossier h-10 w-full px-3 text-[14px]"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-1 block text-[13px] font-semibold text-[var(--color-ink)]"
                >
                  Email
                </label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input-dossier h-10 w-full px-3 text-[14px]"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1 block text-[13px] font-semibold text-[var(--color-ink)]"
                >
                  Password
                </label>
                <PasswordInput
                  id="signup-password"
                  name="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <p className="mt-1 font-mono-data text-[11px] text-[var(--color-muted)]">
                  Minimum 8 characters.
                </p>
              </div>

              <button type="submit" disabled={busy} className="btn-primary h-10 w-full px-4 text-[13px]">
                {submitting ? (
                  <TailorLoader size="sm" tone="inverse" label="Creating account" />
                ) : (
                  "Create account"
                )}
              </button>
            </form>
          </>
        )}
      </div>

      <p className="mt-5 text-[13px] text-[var(--color-muted)]">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-[var(--color-accent)] hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
