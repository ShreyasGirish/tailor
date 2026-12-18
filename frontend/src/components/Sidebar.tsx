"use client";

import {
  Briefcase,
  ChatCenteredText,
  FileText,
  User,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";

import { type NavIconKey, PRIMARY_NAV_ITEMS } from "@/lib/navigation";

const ICONS: Record<
  NavIconKey,
  ComponentType<{ size?: number; weight?: "regular" | "fill"; "aria-hidden"?: boolean }>
> = {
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

  return (
    <div className="flex h-full flex-col bg-[var(--color-surface)]">
      <div className="flex h-14 items-center justify-between border-b border-[var(--color-border)] px-5">
        <Link
          href="/profile"
          onClick={onNavigate}
          className="font-heading text-[16px] font-bold tracking-[0.04em] text-[var(--color-ink)]"
        >
          TAILOR
        </Link>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] md:hidden"
          >
            <X size={16} weight="regular" aria-hidden="true" />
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
                  onClick={onNavigate}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex items-center gap-2.5 rounded-[6px] px-3 py-2 text-[13px] leading-[20px] transition-colors ${
                    isActive
                      ? "bg-[var(--color-accent-soft)] font-medium text-[var(--color-ink)]"
                      : "font-normal text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[var(--color-accent)]"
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

      <div className="border-t border-[var(--color-border)] px-5 py-4">
        <p className="text-[12px] leading-[18px] text-[var(--color-muted)]">
          Master Profile is the single verified source for every draft.
        </p>
      </div>
    </div>
  );
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-[240px] shrink-0 border-r border-[var(--color-border)] md:sticky md:top-0 md:block md:h-dvh">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#111827]/25"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 h-full w-[260px] max-w-[82vw] border-r border-[var(--color-border)] bg-[var(--color-surface)]">
            <SidebarContent onNavigate={onCloseMobile} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
