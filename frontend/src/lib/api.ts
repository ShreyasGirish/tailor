import type {
  CareerProfile,
  MasterProfile,
  OnboardingPayload,
  ProfileSectionName,
  ResumeApprovePayload,
  ResumeApproveResponse,
  ResumeRecord,
  UserMe,
} from "@/lib/types";

export interface BackendHealth {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  ai_provider: string;
  ai_configured: boolean;
  supabase_configured?: boolean;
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

async function apiRequest<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const isFormData = options.body instanceof FormData;

  const headers: HeadersInit = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers ?? {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    let message = `Request failed with HTTP ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (typeof payload.detail === "string" && payload.detail.length > 0) {
        message = payload.detail;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function fetchMe(accessToken: string): Promise<UserMe> {
  return apiRequest<UserMe>("/api/v1/me", accessToken);
}

export function submitOnboarding(
  accessToken: string,
  payload: OnboardingPayload
): Promise<UserMe> {
  return apiRequest<UserMe>("/api/v1/me/onboarding", accessToken, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchMasterProfile(accessToken: string): Promise<MasterProfile> {
  return apiRequest<MasterProfile>("/api/v1/profile", accessToken);
}

export function updateCareerProfile(
  accessToken: string,
  payload: Partial<CareerProfile>
): Promise<CareerProfile> {
  return apiRequest<CareerProfile>("/api/v1/profile", accessToken, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function createSectionItem<T>(
  accessToken: string,
  section: ProfileSectionName,
  payload: Record<string, unknown>
): Promise<T> {
  return apiRequest<T>(`/api/v1/profile/${section}`, accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSectionItem<T>(
  accessToken: string,
  section: ProfileSectionName,
  itemId: string,
  payload: Record<string, unknown>
): Promise<T> {
  return apiRequest<T>(`/api/v1/profile/${section}/${itemId}`, accessToken, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteSectionItem(
  accessToken: string,
  section: ProfileSectionName,
  itemId: string
): Promise<void> {
  return apiRequest<void>(`/api/v1/profile/${section}/${itemId}`, accessToken, {
    method: "DELETE",
  });
}

export function fetchResumes(accessToken: string): Promise<ResumeRecord[]> {
  return apiRequest<ResumeRecord[]>("/api/v1/resumes", accessToken);
}

export function fetchResume(accessToken: string, resumeId: string): Promise<ResumeRecord> {
  return apiRequest<ResumeRecord>(`/api/v1/resumes/${resumeId}`, accessToken);
}

export function uploadAndParseResume(
  accessToken: string,
  file: File
): Promise<ResumeRecord> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<ResumeRecord>("/api/v1/resumes/upload-and-parse", accessToken, {
    method: "POST",
    body: formData,
  });
}

export function approveResume(
  accessToken: string,
  resumeId: string,
  payload: ResumeApprovePayload
): Promise<ResumeApproveResponse> {
  return apiRequest<ResumeApproveResponse>(`/api/v1/resumes/${resumeId}/approve`, accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
