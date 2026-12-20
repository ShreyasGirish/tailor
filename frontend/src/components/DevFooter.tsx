"use client";

import { ArrowClockwise, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";

import { Skeleton } from "@/components/ui/Skeleton";
import {
  type HealthCheckResult,
  fetchBackendHealth,
  getApiBaseUrl,
} from "@/lib/api";

type FooterState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "connected"; data: HealthCheckResult }
  | { status: "error"; message: string };

/**
 * Compact, collapsed-by-default developer status pill pinned quietly in the
 * bottom-right corner of authenticated workspace pages only.
 */
export function DevFooter() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<FooterState>({ status: "idle" });

  const checkHealth = useCallback(async (signal?: AbortSignal) => {
    setState({ status: "loading" });
    try {
      const data = await fetchBackendHealth(signal);
      setState({ status: "connected", data });
    } catch (error) {
      if (signal?.aborted) return;
      const reason =
        error instanceof Error ? error.message : "Could not reach backend API";
      setState({ status: "error", message: reason });
    }
  }, []);

  useEffect(() => {
    if (!open || state.status !== "idle") return;
    const controller = new AbortController();
    void checkHealth(controller.signal);
    return () => controller.abort();
  }, [open, state.status, checkHealth]);

  const apiBase = getApiBaseUrl();

  if (!open) {
    return (
      <div className="fixed bottom-3 right-3 z-20">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-label="Open backend status details"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--color-border)] bg-[var(--color-surface)]/95 px-2.5 py-1 font-mono-data text-[10px] font-medium text-[var(--color-muted)] transition-colors hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
        >
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-1.5 rounded-[1px] bg-[var(--color-ok)]"
          />
          Status
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Backend status"
      className="fixed bottom-3 right-3 z-30 w-[300px] max-w-[calc(100vw-24px)] rounded-[6px] border-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface)] p-3 shadow-[3px_3px_0px_#1C1917]"
    >
      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
        <span className="font-mono-data text-[11px] font-semibold text-[var(--color-ink)]">
          API Status
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close backend status"
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
        >
          <X size={13} weight="bold" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 space-y-2 text-[11px]">
        {state.status === "loading" || state.status === "idle" ? (
          <div className="flex items-center gap-2" aria-busy="true">
            <Skeleton className="h-2 w-2 rounded-[1px]" />
            <span className="font-mono-data text-[var(--color-muted)]">Checking API</span>
          </div>
        ) : state.status === "connected" ? (
          <dl className="space-y-1 font-mono-data text-[var(--color-muted)]">
            <div className="flex justify-between">
              <dt>State</dt>
              <dd className="font-medium text-[var(--color-ok)]">Connected</dd>
            </div>
            <div className="flex justify-between">
              <dt>Version</dt>
              <dd className="text-[var(--color-ink)]">v{state.data.health.version}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Provider</dt>
              <dd className="text-[var(--color-ink)]">{state.data.health.ai_provider}</dd>
            </div>
            <div className="flex justify-between">
              <dt>AI / DB</dt>
              <dd className="text-[var(--color-ink)]">
                {state.data.health.ai_configured ? "ready" : "unset"} /{" "}
                {state.data.health.supabase_configured ? "ready" : "unset"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Latency</dt>
              <dd className="text-[var(--color-ink)]">{state.data.latencyMs}ms</dd>
            </div>
          </dl>
        ) : (
          <p role="alert" className="text-[var(--color-error)]">
            Unreachable: {state.message}
          </p>
        )}

        <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-2">
          <span className="truncate font-mono-data text-[10px] text-[var(--color-muted)]">
            {apiBase}/health
          </span>
          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={state.status === "loading"}
            className="btn-secondary shrink-0 px-2 py-0.5 text-[11px]"
          >
            <ArrowClockwise size={11} weight="bold" aria-hidden="true" />
            Recheck
          </button>
        </div>
      </div>
    </aside>
  );
}
