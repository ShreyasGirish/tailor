"use client";

import { GoogleLogo } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { createClient, isGoogleProviderEnabled } from "@/lib/supabase/client";
import { formatAuthError } from "@/lib/supabase/errors";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/profile";
  const callbackError = searchParams.get("error");
  const callbackMessage = searchParams.get("message");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthPending, setOauthPending] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (!callbackError) return null;
    if (callbackMessage) return formatAuthError(callbackMessage, "Sign-in callback failed.");
    return "Sign-in callback could not be verified. Try signing in again.";
  });

  const busy = submitting || oauthPending;

  async function handleEmailSignIn(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(formatAuthError(signInError, "Could not sign in."));
        return;
      }
      router.push(nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/profile");
      router.refresh();
    } catch (err) {
      setError(formatAuthError(err, "Could not sign in."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    setOauthPending(true);
    try {
      const googleEnabled = await isGoogleProviderEnabled();
      if (googleEnabled === false) {
        setError(
          "Google sign-in is not enabled in Supabase yet. Enable Google under Authentication → Providers, or sign in with email and password."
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
      <div className="mb-7">
        <Link
          href="/"
          className="font-heading text-[20px] font-bold tracking-[-0.02em] text-[var(--color-ink)]"
        >
          TAILOR
        </Link>
        <h1 className="font-heading mt-5 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]">
          Sign in to your workspace
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-[var(--color-muted)]">
          Access your verified Master Career Profile, tailored drafts, and applications.
        </p>
      </div>

      <div className="panel-dossier p-6">
        {error ? (
          <div className="mb-5">
            <InlineError message={error} />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={busy}
          className="btn-secondary h-10 w-full px-4 text-[13px]"
        >
          <GoogleLogo size={16} weight="bold" aria-hidden="true" />
          {oauthPending ? "Checking Google sign-in" : "Continue with Google"}
        </button>

        <div className="my-5 flex items-center gap-3 font-mono-data text-[11px] text-[var(--color-muted)]">
          <div className="h-px flex-1 bg-[var(--color-border)]" />
          <span>or</span>
          <div className="h-px flex-1 bg-[var(--color-border)]" />
        </div>

        <form onSubmit={(e) => void handleEmailSignIn(e)} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-[13px] font-semibold text-[var(--color-ink)]"
            >
              Email
            </label>
            <input
              id="login-email"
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
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="text-[13px] font-semibold text-[var(--color-ink)]"
              >
                Password
              </label>
              <Link
                href="/reset-password"
                className="text-[12px] font-semibold text-[var(--color-accent)] hover:underline"
              >
                Forgot password
              </Link>
            </div>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-dossier h-10 w-full px-3 text-[14px]"
            />
          </div>

          <button type="submit" disabled={busy} className="btn-primary h-10 w-full px-4 text-[13px]">
            {submitting ? "Signing in" : "Sign in"}
          </button>
        </form>
      </div>

      <p className="mt-5 text-[13px] text-[var(--color-muted)]">
        No account yet?{" "}
        <Link href="/signup" className="font-semibold text-[var(--color-accent)] hover:underline">
          Create account
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
