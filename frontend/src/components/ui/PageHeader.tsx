import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 border-b border-[var(--color-border)] pb-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="max-w-[68ch]">
        <h1 className="font-heading text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]">
          {title}
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-[var(--color-muted)]">
          {description}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
