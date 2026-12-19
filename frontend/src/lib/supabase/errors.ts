export function formatAuthError(error: unknown, fallback: string): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const lower = raw.toLowerCase();

  if (
    lower.includes("provider is not enabled") ||
    lower.includes("unsupported provider")
  ) {
    return "Google sign-in is not enabled in Supabase yet. Enable Google under Authentication → Providers, or use email and password.";
  }

  if (
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("too many requests") ||
    lower.includes("for security purposes") ||
    lower.includes("429")
  ) {
    return "Too many auth email requests right now (Supabase rate limit). Wait a minute and try again.";
  }

  if (lower.includes("email not confirmed")) {
    return "Your email address is not confirmed yet. Open the confirmation link sent to your inbox before signing in.";
  }

  if (lower.includes("invalid login credentials")) {
    return "Email or password did not match an existing account.";
  }

  if (lower.includes("already registered") || lower.includes("already been registered")) {
    return "An account with this email already exists. Try signing in or resetting your password.";
  }

  return raw || fallback;
}
