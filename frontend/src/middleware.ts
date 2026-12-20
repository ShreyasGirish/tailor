import { type NextRequest, NextResponse } from "next/server";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/profile",
  "/job-tailor",
  "/interview-prep",
  "/applications",
  "/onboarding",
];

const PUBLIC_AUTH_REDIRECT_ROUTES = ["/", "/login", "/signup"];

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token"));
}

/**
 * Fast local cookie-based route gating.
 * Avoids slow remote supabase.auth.getUser() round-trips on every internal tab switch;
 * FastAPI enforces strict JWT verification on every backend API request.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname === "/reset-password" ||
    pathname.startsWith("/auth/callback")
  ) {
    return NextResponse.next();
  }

  const hasSessionCookie = hasSupabaseAuthCookie(request);
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthRedirectRoute = PUBLIC_AUTH_REDIRECT_ROUTES.some(
    (route) => pathname === route
  );

  if (isProtected && !hasSessionCookie) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRedirectRoute && hasSessionCookie) {
    const nextUrl = request.nextUrl.clone();
    nextUrl.pathname = "/dashboard";
    nextUrl.search = "";
    return NextResponse.redirect(nextUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|api|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$).*)",
  ],
};
