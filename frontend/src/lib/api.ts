export interface BackendHealth {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  ai_provider: string;
  ai_configured: boolean;
  timestamp: string;
}

export interface HealthCheckResult {
  health: BackendHealth;
  latencyMs: number;
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  const base = configured && configured.length > 0 ? configured : "http://localhost:8000";
  return base.replace(/\/+$/, "");
}

export async function fetchBackendHealth(signal?: AbortSignal): Promise<HealthCheckResult> {
  const url = `${getApiBaseUrl()}/health`;
  const start = performance.now();

  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health endpoint responded with HTTP ${response.status}`);
  }

  const data = (await response.json()) as Partial<BackendHealth>;
  if (!data.status || !data.version || !data.service) {
    throw new Error("Health endpoint returned an unexpected payload");
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - start));
  return {
    health: data as BackendHealth,
    latencyMs,
  };
}
