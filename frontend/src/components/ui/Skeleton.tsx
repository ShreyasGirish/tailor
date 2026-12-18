interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[4px] bg-[var(--color-surface-subtle)] ${className}`}
    />
  );
}
