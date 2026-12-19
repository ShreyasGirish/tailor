"use client";

import { List } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";

import { DevFooter } from "@/components/DevFooter";
import { Sidebar } from "@/components/Sidebar";

const STANDALONE_ROUTES = ["/login", "/signup", "/reset-password", "/onboarding"];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStandalone = STANDALONE_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (isStandalone) {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
        <main className="flex flex-1 items-center justify-center px-5 py-12">
          {children}
        </main>
        <DevFooter />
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
        <div className="flex h-14 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 md:hidden">
          <Link
            href="/profile"
            className="font-heading text-[16px] font-bold tracking-[0.04em] text-[var(--color-ink)]"
          >
            TAILOR
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
          >
            <List size={16} weight="regular" aria-hidden="true" />
          </button>
        </div>

        <main className="flex-1 px-5 py-7 md:px-8 md:py-10">
          <div className="mx-0 w-full max-w-[920px]">{children}</div>
        </main>

        <DevFooter />
      </div>
    </div>
  );
}
