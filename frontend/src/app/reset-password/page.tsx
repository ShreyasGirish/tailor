"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TailorLoader } from "@/components/ui/TailorLoader";
import { createClient } from "@/lib/supabase/client";
import { formatAuthError } from "@/lib/supabase/errors";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackError = searchParams.get("error");
  const callbackMessage = searchParams.get("message");

  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (!callbackError) return null;
    return formatAuthError(
      callbackMessage || callbackError,
      "Password recovery link is invalid or has expired. Request a new link below."
    );
  });

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    void supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) {
        setHasRecoverySession(true);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setHasRecoverySession(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSendReset(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (resetError) {
        setError(formatAuthError(resetError, "Could not send password reset email."));
        return;
      }
      setSent(true);
    } catch (err) {
      setError(formatAuthError(err, "Could not send password reset email."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdatePassword(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateError) {
        setError(formatAuthError(updateError, "Could not update password."));
        return;
      }
      setUpdated(true);
    } catch (err) {
      setError(formatAuthError(err, "Could not update password."));
    } finally {
      setSubmitting(false);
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
          {hasRecoverySession && !updated ? "Choose a new password" : "Reset password"}
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-[var(--color-muted)]">
          {hasRecoverySession && !updated
            ? "Enter a new password for your TAILOR account."
            : "Enter your account email and we will send a recovery link."}
        </p>
      </div>

      <div className="panel-dossier p-6">
        {updated ? (
          <div className="space-y-3">
            <h2 className="font-heading text-[18px] font-semibold text-[var(--color-ink)]">
              Password updated
            </h2>
            <p className="text-[14px] leading-[22px] text-[var(--color-muted)]">
              Your new password is saved. You can continue to your workspace.
            </p>
            <button
              type="button"
              onClick={() => {
                router.push("/profile");
                router.refresh();
              }}
              className="btn-primary h-9 px-4 text-[13px]"
            >
              Open workspace
            </button>
          </div>
        ) : hasRecoverySession ? (
          <form onSubmit={(e) => void handleUpdatePassword(e)} className="space-y-4">
            {error ? <InlineError message={error} /> : null}
            <div>
              <label
                htmlFor="new-password"
                className="mb-1.5 block text-[13px] font-semibold text-[var(--color-ink)]"
              >
                New password
              </label>
              <PasswordInput
                id="new-password"
                name="new-password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="confirm-password"
                className="mb-1.5 block text-[13px] font-semibold text-[var(--color-ink)]"
              >
                Confirm new password
              </label>
              <PasswordInput
                id="confirm-password"
                name="confirm-password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary h-10 w-full px-4 text-[13px]">
              {submitting ? (
                <TailorLoader size="sm" tone="inverse" label="Updating password" />
              ) : (
                "Update password"
              )}
            </button>
          </form>
        ) : sent ? (
          <div className="space-y-3">
            <h2 className="font-heading text-[18px] font-semibold text-[var(--color-ink)]">
              Reset link sent
            </h2>
            <p className="text-[14px] leading-[22px] text-[var(--color-muted)]">
              Check <span className="font-semibold text-[var(--color-ink)]">{email}</span> for a
              recovery link. Opening it will bring you back here to set a new password.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={() => setSent(false)} className="btn-secondary h-9 px-3.5 text-[13px]">
                Use another email
              </button>
              <Link
                href="/login"
                className="inline-flex h-9 items-center px-3 text-[13px] font-semibold text-[var(--color-accent)] hover:underline"
              >
                Return to sign in
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSendReset(e)} className="space-y-4">
            {error ? <InlineError message={error} /> : null}
            <div>
              <label
                htmlFor="reset-email"
                className="mb-1.5 block text-[13px] font-semibold text-[var(--color-ink)]"
              >
                Email
              </label>
              <input
                id="reset-email"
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

            <button type="submit" disabled={submitting} className="btn-primary h-10 w-full px-4 text-[13px]">
              {submitting ? (
                <TailorLoader size="sm" tone="inverse" label="Sending link" />
              ) : (
                "Send reset link"
              )}
            </button>
          </form>
        )}
      </div>

      <p className="mt-5 text-[13px] text-[var(--color-muted)]">
        <Link href="/login" className="font-semibold text-[var(--color-accent)] hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
