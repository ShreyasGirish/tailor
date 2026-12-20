"use client";

import { List } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";

import { DevFooter } from "@/components/DevFooter";
import { TailorLogo } from "@/components/icons/TailorLogo";
import { Sidebar } from "@/components/Sidebar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const AUTH_ROUTES = ["/login", "/signup", "/reset-password", "/onboarding"];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Public Welcome page renders cleanly without DevFooter or workspace sidebar.
  if (pathname === "/") {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
        {children}
      </div>
    );
  }

  // Auth & onboarding pages stay completely clean without DevFooter.
  const isAuthStandalone = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (isAuthStandalone) {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
        <div className="flex items-center justify-end px-5 pt-4 md:px-10">
          <ThemeToggle />
        </div>
        <main className="flex flex-1 items-center justify-center px-5 py-6">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full bg-[var(--color-paper)] text-[var(--color-ink)]">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 items-center justify-between border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface)] px-4 md:hidden">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 font-heading text-[18px] font-bold tracking-[-0.02em] text-[var(--color-ink)]"
          >
            <TailorLogo className="h-8 w-auto" />
            <span>TAILOR</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="btn-secondary h-8 w-8"
          >
            <List size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <main className="flex-1 px-5 py-7 pb-14 md:px-10 md:py-10 md:pb-16">
          <div
            className={`mx-auto w-full ${
              pathname === "/dashboard" ||
              pathname.startsWith("/dashboard/") ||
              pathname === "/job-tailor" ||
              pathname.startsWith("/job-tailor/") ||
              pathname === "/interview-prep" ||
              pathname.startsWith("/interview-prep/") ||
              pathname === "/applications" ||
              pathname.startsWith("/applications/")
                ? "max-w-[1220px]"
                : "max-w-5xl"
            }`}
          >
            {children}
          </div>
        </main>

        <DevFooter />
      </div>
    </div>
  );
}
