import { Skeleton } from "@/components/ui/Skeleton";
import { TailorLoader } from "@/components/ui/TailorLoader";

export default function Loading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading workspace">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border)] pb-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <TailorLoader label="Preparing workspace" />
      </div>
      <div className="sheet-dossier space-y-5 p-6">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-full max-w-[60ch]" />
        <Skeleton className="h-4 w-full max-w-[48ch]" />
        <div className="space-y-3 border-t border-[var(--color-border)] pt-5">
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
    </div>
  );
}
