"use client";

import { ArrowClockwise } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";

import { Skeleton } from "@/components/ui/Skeleton";
import {
  type HealthCheckResult,
  fetchBackendHealth,
  getApiBaseUrl,
} from "@/lib/api";

type FooterState =
  | { status: "loading" }
  | { status: "connected"; data: HealthCheckResult }
  | { status: "error"; message: string };

export function DevFooter() {
  const [state, setState] = useState<FooterState>({ status: "loading" });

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
    const controller = new AbortController();
    void checkHealth(controller.signal);
    return () => controller.abort();
  }, [checkHealth]);

  const apiBase = getApiBaseUrl();

  return (
    <footer
      aria-label="Development backend status"
      className="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2.5 md:px-8"
    >
      <div className="flex min-h-[24px] flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[12px] leading-[16px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {state.status === "loading" ? (
            <div className="flex items-center gap-2.5" aria-busy="true">
              <Skeleton className="h-2 w-2 rounded-[2px]" />
              <span className="text-[var(--color-muted)]">Checking backend</span>
              <Skeleton className="h-3 w-20" />
            </div>
          ) : state.status === "connected" ? (
            <>
              <span className="inline-flex items-center gap-2 font-medium text-[var(--color-ok)]">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-[1px] bg-[var(--color-ok)]"
                />
                Backend connected
              </span>
              <span className="font-mono-data text-[var(--color-muted)]">
                v{state.data.health.version}
              </span>
              <span className="font-mono-data text-[var(--color-muted)]">
                provider={state.data.health.ai_provider}
              </span>
              <span className="font-mono-data text-[var(--color-muted)]">
                ai={state.data.health.ai_configured ? "ready" : "key-unset"}
              </span>
              {typeof state.data.health.supabase_configured === "boolean" ? (
                <span className="font-mono-data text-[var(--color-muted)]">
                  db={state.data.health.supabase_configured ? "configured" : "unset"}
                </span>
              ) : null}
              <span className="font-mono-data text-[var(--color-muted)]">
                {state.data.latencyMs}ms
              </span>
            </>
          ) : (
            <div role="alert" className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--color-error)]">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-[1px] bg-[var(--color-error)]"
                />
                Backend unreachable
              </span>
              <span className="text-[var(--color-muted)]">{state.message}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4">
          <span className="hidden font-mono-data text-[var(--color-muted)] sm:inline">
            {apiBase}/health
          </span>
          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={state.status === "loading"}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ArrowClockwise size={13} weight="regular" aria-hidden="true" />
            Recheck
          </button>
        </div>
      </div>
    </footer>
  );
}
