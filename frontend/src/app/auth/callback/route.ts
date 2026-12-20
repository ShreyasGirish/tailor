import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { createServerSupabaseClient } from "@/lib/supabase/server";

function isPkceVerifierMismatch(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("code verifier") ||
    lower.includes("pkce") ||
    lower.includes("both auth code and code verifier") ||
    lower.includes("invalid flow state")
  );
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const errorParam = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");
  const next = searchParams.get("next") ?? "/dashboard";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  if (errorParam) {
    const target = safeNext === "/reset-password" ? "/reset-password" : "/login";
    const query = new URLSearchParams({
      error: errorParam,
      ...(errorDescription ? { message: errorDescription } : {}),
    });
    return NextResponse.redirect(`${origin}${target}?${query.toString()}`);
  }

  const supabase = await createServerSupabaseClient();

  // 1. Token hash OTP confirmation flow (email signup, recovery, magic link)
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    if (type === "signup" || type === "email") {
      return NextResponse.redirect(`${origin}/login?confirmed=1`);
    }
    const target = safeNext === "/reset-password" ? "/reset-password" : "/login";
    const query = new URLSearchParams({
      error: "auth_callback_failed",
      message: error.message,
    });
    return NextResponse.redirect(`${origin}${target}?${query.toString()}`);
  }

  // 2. PKCE authorization code exchange flow
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }

    // If user clicked the email confirmation link in a different browser/tab,
    // Supabase has already verified the email server-side before redirecting here.
    if (isPkceVerifierMismatch(error.message)) {
      if (safeNext === "/reset-password") {
        const query = new URLSearchParams({
          error: "recovery_link_browser_mismatch",
          message:
            "Open the password reset link in the same browser tab where you requested it, or request a new link below.",
        });
        return NextResponse.redirect(`${origin}/reset-password?${query.toString()}`);
      }
      return NextResponse.redirect(`${origin}/login?confirmed=1`);
    }

    const query = new URLSearchParams({
      error: "auth_callback_failed",
      message: error.message,
    });
    return NextResponse.redirect(`${origin}/login?${query.toString()}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
