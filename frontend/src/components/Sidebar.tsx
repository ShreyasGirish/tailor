"use client";

import {
  Briefcase,
  ChatCenteredText,
  FileText,
  House,
  SignOut,
  User,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentType, useEffect, useState } from "react";

import { TailorLogo } from "@/components/icons/TailorLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { invalidateCache } from "@/lib/cache";
import { type NavIconKey, PRIMARY_NAV_ITEMS } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/client";

const ICONS: Record<
  NavIconKey,
  ComponentType<{ size?: number; weight?: "regular" | "fill"; "aria-hidden"?: boolean }>
> = {
  home: House,
  profile: User,
  tailor: FileText,
  interview: ChatCenteredText,
  applications: Briefcase,
};

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    try {
      const supabase = createClient();
      void supabase.auth.getSession().then(({ data }) => {
        if (active && data.session?.user?.email) {
          setUserEmail(data.session.user.email);
        }
      });
    } catch {
      // Ignore if env vars missing in static preview
    }
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    try {
      invalidateCache();
      const supabase = createClient();
      await supabase.auth.signOut();
    } finally {
      onNavigate?.();
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="flex h-full flex-col bg-[var(--color-surface)]">
      <div className="flex h-14 items-center justify-between border-b-[1.5px] border-[var(--color-ink)] px-5">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="inline-flex items-center gap-2 font-heading text-[18px] font-bold tracking-[-0.02em] text-[var(--color-ink)]"
        >
          <TailorLogo className="h-8 w-auto" />
          <span>TAILOR</span>
        </Link>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] border-[1.5px] border-[var(--color-ink)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] md:hidden"
          >
            <X size={15} weight="bold" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav aria-label="Primary navigation" className="flex-1 px-3 py-4">
        <ul className="flex flex-col gap-1">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = ICONS[item.icon];
            const isActive =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(`${item.href}/`));

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch={true}
                  onClick={onNavigate}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex items-center gap-2.5 rounded-[4px] px-3 py-2 text-[13px] leading-[20px] transition-colors ${
                    isActive
                      ? "bg-[var(--color-accent-soft)] font-semibold text-[var(--color-ink)]"
                      : "font-medium text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r-[2px] bg-[var(--color-accent)]"
                    />
                  ) : null}
                  <Icon
                    size={16}
                    weight={isActive ? "fill" : "regular"}
                    aria-hidden={true}
                  />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-2 border-t border-[var(--color-border)] px-4 py-4">
        <ThemeToggle showLabel={true} />
        {userEmail ? (
          <div className="space-y-2 pt-1">
            <p
              className="truncate px-1 font-mono-data text-[11px] text-[var(--color-ink-secondary)]"
              title={userEmail}
            >
              {userEmail}
            </p>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="flex w-full cursor-pointer items-center gap-2 rounded-[4px] px-2 py-1.5 text-[12px] font-medium text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
            >
              <SignOut size={14} weight="regular" aria-hidden="true" />
              Sign out
            </button>
          </div>
        ) : (
          <p className="px-1 text-[12px] leading-[18px] text-[var(--color-muted)]">
            Master Profile is the single verified source for every draft.
          </p>
        )}
      </div>
    </div>
  );
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  return (
    <>
      <aside className="hidden w-[240px] shrink-0 border-r-[1.5px] border-[var(--color-ink)] md:sticky md:top-0 md:block md:h-dvh">
        <SidebarContent />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#1C1917]/35"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 h-full w-[260px] max-w-[82vw] border-r-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface)]">
            <SidebarContent onNavigate={onCloseMobile} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
