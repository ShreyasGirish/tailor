import { Skeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading workspace">
      <div className="space-y-2 border-b border-[var(--color-border)] pb-6">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-5">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-full max-w-[60ch]" />
        <Skeleton className="h-4 w-full max-w-[48ch]" />
        <div className="border-t border-[var(--color-border)] pt-5 space-y-3">
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
    </div>
  );
}
