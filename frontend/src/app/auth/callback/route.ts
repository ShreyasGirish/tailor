import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const errorParam = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");
  const next = searchParams.get("next") ?? "/profile";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/profile";

  if (errorParam) {
    const target = safeNext === "/reset-password" ? "/reset-password" : "/login";
    const query = new URLSearchParams({
      error: errorParam,
      ...(errorDescription ? { message: errorDescription } : {}),
    });
    return NextResponse.redirect(`${origin}${target}?${query.toString()}`);
  }

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    const query = new URLSearchParams({
      error: "auth_callback_failed",
      message: error.message,
    });
    return NextResponse.redirect(`${origin}/login?${query.toString()}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
