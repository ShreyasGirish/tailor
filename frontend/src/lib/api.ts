import type {
  ApplicationRecord,
  ApplicationStatus,
  CareerProfile,
  DBDifficulty,
  InterviewAnswerRecord,
  InterviewMode,
  InterviewRoundItem,
  InterviewRoundType,
  InterviewSession,
  InterviewSessionStatus,
  JobWithAnalysis,
  MasterProfile,
  OnboardingPayload,
  OutreachKit,
  ProfileSectionName,
  ResumeApprovePayload,
  ResumeApproveResponse,
  ResumeRecord,
  TailoredResumeDraft,
  TailoredResumeResponse,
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

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "";
    if (
      raw.toLowerCase().includes("failed to fetch") ||
      raw.toLowerCase().includes("networkerror") ||
      raw.toLowerCase().includes("load failed")
    ) {
      throw new Error(
        `Could not reach the TAILOR backend (${getApiBaseUrl()}). Verify the backend server is running and try again.`
      );
    }
    throw error;
  }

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

// ============================================================================
// Phase 3: Jobs, Tailoring, ATS & Document Export
// ============================================================================

export function analyzeJobText(
  accessToken: string,
  payload: {
    raw_description: string;
    title_override?: string;
    company_override?: string;
    source_url?: string;
  }
): Promise<JobWithAnalysis> {
  return apiRequest<JobWithAnalysis>("/api/v1/jobs/analyze", accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function analyzeJobFile(
  accessToken: string,
  file: File,
  titleOverride?: string,
  companyOverride?: string
): Promise<JobWithAnalysis> {
  const formData = new FormData();
  formData.append("file", file);
  if (titleOverride) formData.append("title_override", titleOverride);
  if (companyOverride) formData.append("company_override", companyOverride);
  return apiRequest<JobWithAnalysis>("/api/v1/jobs/analyze-file", accessToken, {
    method: "POST",
    body: formData,
  });
}

export function fetchJobs(accessToken: string): Promise<JobWithAnalysis[]> {
  return apiRequest<JobWithAnalysis[]>("/api/v1/jobs", accessToken);
}

export function tailorResumeForJob(
  accessToken: string,
  jobId: string
): Promise<TailoredResumeResponse> {
  return apiRequest<TailoredResumeResponse>(`/api/v1/jobs/${jobId}/tailor`, accessToken, {
    method: "POST",
  });
}

export function fetchTailoredForJob(
  accessToken: string,
  jobId: string
): Promise<TailoredResumeResponse[]> {
  return apiRequest<TailoredResumeResponse[]>(`/api/v1/jobs/${jobId}/tailored`, accessToken);
}

export function updateTailoredResume(
  accessToken: string,
  resumeId: string,
  payload: { title?: string; tailored_resume: TailoredResumeDraft }
): Promise<TailoredResumeResponse> {
  return apiRequest<TailoredResumeResponse>(`/api/v1/resumes/${resumeId}/tailored`, accessToken, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function downloadResumeExport(
  accessToken: string,
  resumeId: string,
  format: "pdf" | "docx"
): Promise<{ blob: Blob; filename: string }> {
  const url = `${getApiBaseUrl()}/api/v1/resumes/${resumeId}/export/${format}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    let message = `Export failed with HTTP ${response.status}`;
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Ignore non-JSON body
    }
    throw new Error(message);
  }
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? `tailored-resume.${format}`;
  const blob = await response.blob();
  return { blob, filename };
}

export function generateOutreachKit(
  accessToken: string,
  tailoredResumeId: string
): Promise<OutreachKit> {
  return apiRequest<OutreachKit>(
    `/api/v1/tailor/${tailoredResumeId}/outreach`,
    accessToken,
    { method: "POST" }
  );
}

// ============================================================================
// Phase 4: Interview Prep (FR-07) & Application Tracker (FR-08)
// ============================================================================

export function createInterviewSession(
  accessToken: string,
  payload: {
    job_id?: string | null;
    company?: string;
    role?: string;
    career_level?: string;
    mode: InterviewMode;
    round_type?: InterviewRoundType;
    difficulty: DBDifficulty;
    question_count: number;
    past_experience_text?: string;
  }
): Promise<InterviewSession> {
  return apiRequest<InterviewSession>("/api/v1/interviews/sessions", accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchInterviewSessions(accessToken: string): Promise<InterviewSession[]> {
  return apiRequest<InterviewSession[]>("/api/v1/interviews/sessions", accessToken);
}

export function submitInterviewAnswer(
  accessToken: string,
  sessionId: string,
  payload: {
    question_index: number;
    question_text: string;
    answer_text: string;
  }
): Promise<InterviewAnswerRecord> {
  return apiRequest<InterviewAnswerRecord>(
    `/api/v1/interviews/sessions/${sessionId}/answer`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function updateInterviewSessionStatus(
  accessToken: string,
  sessionId: string,
  status: InterviewSessionStatus
): Promise<InterviewSession> {
  return apiRequest<InterviewSession>(`/api/v1/interviews/sessions/${sessionId}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function finishInterviewSession(
  accessToken: string,
  sessionId: string
): Promise<InterviewSession> {
  return apiRequest<InterviewSession>(`/api/v1/interviews/sessions/${sessionId}/finish`, accessToken, {
    method: "POST",
  });
}

export async function transcribeInterviewAudio(
  accessToken: string,
  audioBlob: Blob
): Promise<{ transcript: string }> {
  const formData = new FormData();
  formData.append("file", audioBlob, "answer.webm");
  return apiRequest<{ transcript: string }>("/api/v1/interviews/transcribe", accessToken, {
    method: "POST",
    body: formData,
  });
}

export function fetchApplications(
  accessToken: string,
  params?: { status?: ApplicationStatus | "All"; q?: string }
): Promise<ApplicationRecord[]> {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== "All") sp.set("status", params.status);
  if (params?.q && params.q.trim()) sp.set("q", params.q.trim());
  const qs = sp.toString();
  return apiRequest<ApplicationRecord[]>(`/api/v1/applications${qs ? `?${qs}` : ""}`, accessToken);
}

export function createApplication(
  accessToken: string,
  payload: {
    company: string;
    job_title: string;
    job_id?: string | null;
    resume_id?: string | null;
    status?: ApplicationStatus;
    applied_date?: string | null;
    follow_up_date?: string | null;
    interview_rounds?: InterviewRoundItem[];
    notes?: string | null;
  }
): Promise<ApplicationRecord> {
  return apiRequest<ApplicationRecord>("/api/v1/applications", accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateApplication(
  accessToken: string,
  appId: string,
  payload: {
    company?: string;
    job_title?: string;
    status?: ApplicationStatus;
    applied_date?: string | null;
    follow_up_date?: string | null;
    interview_rounds?: InterviewRoundItem[];
    notes?: string | null;
  }
): Promise<ApplicationRecord> {
  return apiRequest<ApplicationRecord>(`/api/v1/applications/${appId}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteApplication(accessToken: string, appId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/applications/${appId}`, accessToken, {
    method: "DELETE",
  });
}
