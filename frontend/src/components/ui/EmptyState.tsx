import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-3 py-8">
      <h2 className="font-heading text-[18px] leading-[24px] font-semibold tracking-[-0.015em] text-[var(--color-ink)]">
        {title}
      </h2>
      <p className="max-w-[60ch] text-[14px] leading-[22px] text-[var(--color-muted)]">
        {description}
      </p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
