import { ArrowClockwise } from "@phosphor-icons/react";

interface InlineErrorProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function InlineError({ message, onRetry, retryLabel = "Retry" }: InlineErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border-[1.5px] border-[var(--color-error-border)] bg-[var(--color-error-surface)] px-4 py-3 text-[13px] leading-[20px] text-[var(--color-error)]"
    >
      <span>{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border-[1.5px] border-[var(--color-error-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[12px] font-semibold text-[var(--color-error)] hover:bg-[var(--color-error-surface)]"
        >
          <ArrowClockwise size={14} weight="regular" aria-hidden="true" />
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
