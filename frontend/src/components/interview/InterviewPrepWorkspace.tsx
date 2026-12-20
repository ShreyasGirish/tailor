"use client";

import {
  ArrowLeft,
  Microphone,
  MicrophoneSlash,
  SpeakerHigh,
  SpeakerSlash,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { DexterAvatar, type DexterState } from "@/components/interview/DexterAvatar";
import { InlineError } from "@/components/ui/InlineError";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { TailorLoader } from "@/components/ui/TailorLoader";
import {
  createInterviewSession,
  fetchInterviewSessions,
  fetchJobs,
  fetchMe,
  finishInterviewSession,
  submitInterviewAnswer,
  transcribeInterviewAudio,
} from "@/lib/api";
import { getCached, setCached } from "@/lib/cache";
import { createClient } from "@/lib/supabase/client";
import type {
  DBDifficulty,
  InterviewAnswerRecord,
  InterviewMode,
  InterviewQuestion,
  InterviewRoundType,
  InterviewSession,
  JobWithAnalysis,
} from "@/lib/types";

const ROUND_OPTIONS: ReadonlyArray<{
  id: InterviewRoundType;
  label: string;
  helper: string;
}> = [
  {
    id: "full_mock",
    label: "Full Mock",
    helper: "End-to-end mix: intro, project deep-dive, core domain/technical, and behavioral.",
  },
  {
    id: "resume",
    label: "Resume Prep",
    helper: "Deep-dives strictly into your verified projects, experience, trade-offs, and impact.",
  },
  {
    id: "hr_behavioral",
    label: "HR / Behavioral",
    helper: "STAR-method scenarios, conflict resolution, teamwork, motivation, and culture fit.",
  },
  {
    id: "technical",
    label: "Technical / Domain",
    helper: "Conceptual coding/DSA, system design, or core operational and domain scenarios.",
  },
];

const ROUND_LABELS: Record<InterviewRoundType, string> = {
  full_mock: "Full Mock",
  resume: "Resume Prep",
  hr_behavioral: "HR / Behavioral",
  technical: "Technical / Domain",
};

const SOURCE_LABELS = {
  user_pasted_experience: "User-pasted interview experience",
  public_company_pattern: "Public company pattern",
  role_benchmark: "Role-standard benchmark",
} as const;

function formatRecordingTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function InterviewPrepWorkspace() {
  const router = useRouter();

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<JobWithAnalysis[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [activeSession, setActiveSession] = useState<InterviewSession | null>(null);
  const [careerLevel, setCareerLevel] = useState<string>("");

  // Setup form state
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const mode: InterviewMode = "mock";
  const [roundType, setRoundType] = useState<InterviewRoundType>("full_mock");
  const [difficulty, setDifficulty] = useState<DBDifficulty>("medium");
  const [questionCount, setQuestionCount] = useState(4);
  const [pastExperience, setPastExperience] = useState("");
  const [creating, setCreating] = useState(false);

  // Active session & Dexter video-call state
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answerText, setAnswerText] = useState("");
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [retryingCurrent, setRetryingCurrent] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [dexterState, setDexterState] = useState<DexterState>("idle");
  const [muted, setMuted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [expandedPrepIdx, setExpandedPrepIdx] = useState<number | null>(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);
  const transcriptionPromiseRef = useRef<Promise<string> | null>(null);
  const transcriptionResolveRef = useRef<((text: string) => void) | null>(null);
  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  const hydrate = useCallback(async () => {
    const cachedJobs = getCached<JobWithAnalysis[]>("jobs:list");
    const cachedSessions = getCached<InterviewSession[]>("interviews:sessions");
    const cachedLevel = getCached<string | null>("profile:careerLevel");

    if (cachedJobs && cachedSessions) {
      setJobs(cachedJobs);
      setSessions(cachedSessions);
      if (cachedLevel) setCareerLevel(cachedLevel);
      if (cachedJobs.length > 0) {
        setSelectedJobId((prev) => prev || cachedJobs[0].id);
        setRole((prev) => prev || cachedJobs[0].title);
        setCompany((prev) => prev || cachedJobs[0].company || "");
      }
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.replace("/login?next=/interview-prep");
        return;
      }
      setAccessToken(session.access_token);
      const [me, savedJobs, savedSessions] = await Promise.all([
        fetchMe(session.access_token),
        fetchJobs(session.access_token),
        fetchInterviewSessions(session.access_token),
      ]);
      setCareerLevel(me.career_level || "");
      setCached("profile:careerLevel", me.career_level);
      setJobs(savedJobs);
      setCached("jobs:list", savedJobs);
      setSessions(savedSessions);
      setCached("interviews:sessions", savedSessions);
      if (savedJobs.length > 0) {
        setSelectedJobId((prev) => prev || savedJobs[0].id);
        setRole((prev) => prev || savedJobs[0].title);
        setCompany((prev) => prev || savedJobs[0].company || "");
      }
    } catch (err) {
      if (!cachedSessions) {
        setError(err instanceof Error ? err.message : "Could not load Interview Prep.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const hasMediaRecorder =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";
    setSpeechSupported(hasMediaRecorder);
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!isListening) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isListening]);

  // Call timer inside Mock Interview studio
  useEffect(() => {
    if (!activeSession || activeSession.mode !== "mock") {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession]);

  const speakQuestion = useCallback(
    (text: string) => {
      if (muted || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.98;
      utterance.pitch = 0.94;
      utterance.onstart = () => setDexterState("speaking");
      utterance.onend = () => setDexterState("idle");
      utterance.onerror = () => setDexterState("idle");
      window.speechSynthesis.speak(utterance);
    },
    [muted]
  );

  // Stop speech immediately when muted
  useEffect(() => {
    if (muted && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setDexterState((prev) => (prev === "speaking" ? "idle" : prev));
    }
  }, [muted]);

  const stopMicMeter = useCallback(() => {
    if (micRafRef.current !== null) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const startMicMeter = useCallback(
    (stream: MediaStream) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioContextRef.current = ctx;

        const data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i += 1) {
            const norm = (data[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / data.length);
          setMicLevel(Math.min(100, Math.round(rms * 320)));
          micRafRef.current = window.requestAnimationFrame(tick);
        };
        micRafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Ignore AudioContext errors in restricted environments
      }
    },
    []
  );

  function stopListening(): Promise<string> {
    stopMicMeter();
    setIsListening(false);
    setDexterState((prev) => (prev === "listening" ? "idle" : prev));
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      return transcriptionPromiseRef.current ?? Promise.resolve("");
    }
    return Promise.resolve("");
  }

  async function startRecording() {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Microphone recording is unavailable in this browser. Type your answer below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaChunksRef.current = [];
      transcriptionPromiseRef.current = new Promise<string>((resolve) => {
        transcriptionResolveRef.current = resolve;
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          mediaChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopMicMeter();
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        const blob = new Blob(mediaChunksRef.current, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        mediaChunksRef.current = [];
        const token = accessTokenRef.current;
        if (blob.size === 0 || !token) {
          setError("No audio was captured. Please check your microphone or type below.");
          transcriptionResolveRef.current?.("");
          transcriptionResolveRef.current = null;
          return;
        }
        setTranscribing(true);
        setError(null);
        try {
          const { transcript } = await transcribeInterviewAudio(token, blob);
          const clean = transcript.trim();
          if (clean) {
            setAnswerText((prev) => (prev ? `${prev.trim()} ${clean}` : clean));
            transcriptionResolveRef.current?.(clean);
          } else {
            setError("No speech detected in the recording. Please try again or type below.");
            transcriptionResolveRef.current?.("");
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not transcribe audio. You can type your answer below."
          );
          transcriptionResolveRef.current?.("");
        } finally {
          transcriptionResolveRef.current = null;
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      startMicMeter(stream);
      setRecordingSeconds(0);
      setIsListening(true);
      setDexterState("listening");
      setError(null);
    } catch (err) {
      setIsListening(false);
      setDexterState("idle");
      transcriptionResolveRef.current?.("");
      transcriptionResolveRef.current = null;
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone access was denied. Allow microphone permission in your browser settings, or type your answer below."
          : err instanceof Error && err.message
            ? `Could not start microphone recording: ${err.message}`
            : "Microphone access was denied. Allow microphone permission in your browser settings, or type your answer below.";
      setError(msg);
    }
  }

  function toggleListening() {
    if (isListening) {
      void stopListening();
      return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    void startRecording();
  }

  function handleJobChange(jobId: string) {
    setSelectedJobId(jobId);
    const match = jobs.find((j) => j.id === jobId);
    if (match) {
      setRole(match.title);
      setCompany(match.company || "");
    }
  }

  async function handleCreateSession(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    if (!role.trim() && !selectedJobId) {
      setError("Select an analyzed job or enter a target role.");
      return;
    }
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const created = await createInterviewSession(accessToken, {
        job_id: selectedJobId || null,
        company: company.trim() || undefined,
        role: role.trim() || undefined,
        career_level: careerLevel || undefined,
        mode,
        round_type: roundType,
        difficulty,
        question_count: questionCount,
        past_experience_text: pastExperience.trim() || undefined,
      });
      setSessions((prev) => {
        const next = [created, ...prev];
        setCached("interviews:sessions", next);
        return next;
      });
      setActiveSession(created);
      setCurrentIdx(0);
      setRetryingCurrent(false);
      setAnswerText("");
      setExpandedPrepIdx(0);
      if (created.mode === "mock" && created.questions[0]) {
        window.setTimeout(() => speakQuestion(created.questions[0].question_text), 250);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start interview session.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSubmitAnswer(question: InterviewQuestion) {
    if (!accessToken || !activeSession) return;
    let finalAnswer = answerText.trim();
    if (isListening) {
      const transcribed = await stopListening();
      if (transcribed && !finalAnswer.endsWith(transcribed)) {
        finalAnswer = finalAnswer ? `${finalAnswer} ${transcribed}` : transcribed;
      }
    } else if (transcribing && transcriptionPromiseRef.current) {
      const transcribed = await transcriptionPromiseRef.current;
      if (transcribed && !finalAnswer.endsWith(transcribed)) {
        finalAnswer = finalAnswer ? `${finalAnswer} ${transcribed}` : transcribed;
      }
    }

    if (!finalAnswer) {
      setError("No speech was captured. Speak clearly or type your answer below before submitting.");
      return;
    }
    setError(null);
    setSubmittingAnswer(true);
    setDexterState("evaluating");
    try {
      const record = await submitInterviewAnswer(accessToken, activeSession.id, {
        question_index: question.index,
        question_text: question.question_text,
        answer_text: finalAnswer,
      });
      const updatedSession: InterviewSession = {
        ...activeSession,
        answers: [...activeSession.answers, record],
      };
      setActiveSession(updatedSession);
      setSessions((prev) => {
        const next = prev.map((s) => (s.id === updatedSession.id ? updatedSession : s));
        setCached("interviews:sessions", next);
        return next;
      });
      setRetryingCurrent(false);
      setAnswerText("");
      if (activeSession.mode === "mock" && record.feedback?.summary_feedback) {
        speakQuestion(record.feedback.summary_feedback);
      } else {
        setDexterState("idle");
      }
    } catch (err) {
      setDexterState("idle");
      setError(err instanceof Error ? err.message : "Could not evaluate answer.");
    } finally {
      setSubmittingAnswer(false);
    }
  }

  async function handleFinishSession() {
    if (!accessToken || !activeSession) return;
    if (activeSession.answers.length === 0) {
      setError("Submit at least one answer before finishing the interview so Dexter can calculate your verdict.");
      return;
    }
    stopListening();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setError(null);
    setFinishing(true);
    try {
      const updated = await finishInterviewSession(accessToken, activeSession.id);
      setActiveSession(updated);
      setSessions((prev) => {
        const next = prev.map((s) => (s.id === updated.id ? updated : s));
        setCached("interviews:sessions", next);
        return next;
      });
      setDexterState("idle");
      setNotice("Interview finished. Your selection readiness verdict is ready below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not calculate interview verdict.");
    } finally {
      setFinishing(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-8" aria-busy="true">
        <div className="space-y-2 border-b border-[var(--color-border)] pb-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="sheet-dossier space-y-4 p-6">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    );
  }

  const currentQuestion = activeSession?.questions[currentIdx];
  const latestAnswerForCurrent: InterviewAnswerRecord | undefined = activeSession?.answers
    .filter((a) => a.question_index === currentIdx)
    .at(-1);
  const hasFeedbackForCurrent = Boolean(latestAnswerForCurrent?.feedback) && !retryingCurrent;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interview Prep"
        description="Calibrate for your target company and role, study profile-grounded answers, or run a live voice-first mock interview with Dexter."
        action={
          activeSession ? (
            <button
              type="button"
              onClick={() => {
                stopListening();
                if ("speechSynthesis" in window) window.speechSynthesis.cancel();
                setActiveSession(null);
                setDexterState("idle");
                setError(null);
                setNotice(null);
              }}
              className="btn-secondary h-9 px-3.5 text-[13px]"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              All sessions
            </button>
          ) : null
        }
      />

      {error ? <InlineError message={error} /> : null}
      {notice ? (
        <p className="rounded-[4px] border-[1.5px] border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--color-ok)]">
          {notice}
        </p>
      ) : null}

      {/* ==================================================================
          SETUP VIEW — Calibration & Mode Selection + Recent Sessions
         ================================================================== */}
      {!activeSession ? (
        <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <form onSubmit={(e) => void handleCreateSession(e)} className="sheet-dossier p-6 space-y-5">
            <h2 className="font-heading text-[18px] font-semibold text-[var(--color-ink)]">
              Start a calibrated session
            </h2>

            {jobs.length > 0 ? (
              <div>
                <label
                  htmlFor="int-job"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Use analyzed job (optional)
                </label>
                <select
                  id="int-job"
                  className="input-dossier h-9 w-full px-3 text-[13px]"
                  value={selectedJobId}
                  onChange={(e) => handleJobChange(e.target.value)}
                >
                  <option value="">Custom company / role</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title}
                      {job.company ? ` — ${job.company}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="int-company"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Company
                </label>
                <input
                  id="int-company"
                  className="input-dossier h-9 w-full px-3 text-[13px]"
                  placeholder="e.g. Northwind Labs"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="int-role"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Target role
                </label>
                <input
                  id="int-role"
                  required
                  className="input-dossier h-9 w-full px-3 text-[13px]"
                  placeholder="e.g. Junior Backend Engineer"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-[12px] font-semibold text-[var(--color-ink)]">
                Interview Round
              </span>
              <div role="radiogroup" aria-label="Interview Round" className="flex flex-wrap gap-2">
                {ROUND_OPTIONS.map((opt) => {
                  const selected = roundType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setRoundType(opt.id)}
                      className={`cursor-pointer rounded-[4px] border-[1.5px] px-3 py-1.5 font-mono-data text-[12px] font-semibold transition-colors ${
                        selected
                          ? "border-[var(--color-border-strong)] bg-[var(--color-accent)] text-[#FFFDF8]"
                          : "border-[var(--color-border-strong)] bg-[var(--color-paper)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[12px] text-[var(--color-muted)]">
                {ROUND_OPTIONS.find((o) => o.id === roundType)?.helper}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="int-diff"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Difficulty
                </label>
                <select
                  id="int-diff"
                  className="input-dossier h-9 w-full px-2.5 text-[13px]"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DBDifficulty)}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="int-count"
                  className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                >
                  Questions
                </label>
                <select
                  id="int-count"
                  className="input-dossier h-9 w-full px-2.5 text-[13px]"
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                >
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                  <option value={5}>5</option>
                  <option value={6}>6</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="int-exp"
                className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
              >
                Additional notes or context (optional)
              </label>
              <textarea
                id="int-exp"
                rows={3}
                className="input-dossier w-full px-3 py-2 text-[13px] leading-[20px]"
                placeholder="Paste recruiter notes, specific round focus, or past interview experiences (e.g., from AmbitionBox, Glassdoor, or Reddit)..."
                value={pastExperience}
                onChange={(e) => setPastExperience(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={creating} className="btn-primary h-10 px-5 text-[13px]">
                {creating ? (
                  <TailorLoader size="sm" tone="inverse" label="Preparing Dexter" />
                ) : (
                  "Start session"
                )}
              </button>
              <span className="text-[12px] text-[var(--color-muted)]">
                Example answers use only your verified Master Profile.
              </span>
            </div>
          </form>

          {/* Right column: Recent Sessions + Dexter preview */}
          <div className="space-y-6">
            <DexterAvatar state="idle" elapsedSeconds={0} />

            {sessions.length > 0 ? (
              <section className="sheet-dossier overflow-hidden">
                <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-5 py-3">
                  <h2 className="font-mono-data text-[12px] font-semibold text-[var(--color-ink)]">
                    Recent sessions ({sessions.length})
                  </h2>
                </div>
                <ul className="divide-y divide-[var(--color-border)]">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSession(s);
                          setCurrentIdx(0);
                          setAnswerText("");
                          setExpandedPrepIdx(0);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[var(--color-surface-subtle)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[var(--color-ink)]">
                            {s.title}
                          </p>
                          <p className="font-mono-data text-[11px] text-[var(--color-muted)]">
                            {s.answers.length}/{s.questions.length} answered · {s.status}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono-data text-[11px] font-medium text-[var(--color-accent)]">
                          Open
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
      ) : (
        /* ==================================================================
           ACTIVE SESSION — Calibration Header + Prep or Live Mock Room
           ================================================================== */
        <div className="space-y-6">
          {/* Company Calibration Strip */}
          <section className="sheet-dossier p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-[20px] font-semibold text-[var(--color-ink)]">
                  {activeSession.title}
                </h2>
                <p className="mt-1 text-[13px] text-[var(--color-muted)]">
                  {activeSession.calibration.source_note}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono-data text-[11px]">
                <span className="rounded-[4px] border-[1.5px] border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--color-ink)]">
                  {ROUND_LABELS[activeSession.round_type ?? "full_mock"]}
                </span>
                <span className="rounded-[4px] border-[1.5px] border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] px-2.5 py-0.5 font-semibold text-[var(--color-ink)]">
                  {activeSession.calibration.difficulty_level}
                </span>
                <span className="rounded-[4px] border border-[var(--color-info-border)] bg-[var(--color-info-surface)] px-2.5 py-0.5 font-medium text-[var(--color-info)]">
                  {SOURCE_LABELS[activeSession.calibration.source_basis]}
                </span>
              </div>
            </div>

            <div className="mt-4 grid gap-4 border-t border-[var(--color-border)] pt-4 text-[12px] md:grid-cols-3">
              <div>
                <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
                  Typical rounds
                </p>
                <p className="mt-1 text-[var(--color-ink)]">
                  {activeSession.calibration.typical_rounds.join(" → ") || "Standard loop"}
                </p>
              </div>
              <div>
                <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
                  Focus areas
                </p>
                <p className="mt-1 text-[var(--color-ink)]">
                  {activeSession.calibration.focus_areas.join(", ") || "Core role fundamentals"}
                </p>
              </div>
              <div>
                <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
                  Style
                </p>
                <p className="mt-1 text-[var(--color-ink)]">
                  {activeSession.calibration.interview_style || "Structured & practical"}
                </p>
              </div>
            </div>
          </section>

          {/* FINAL VERDICT VIEW (shown once Finish interview completes) */}
          {activeSession.verdict ? (
            <VerdictCard
              verdict={activeSession.verdict}
              onStartNew={() => {
                setActiveSession(null);
                setAnswerText("");
                setNotice(null);
                setError(null);
              }}
            />
          ) : null}

          {/* LIVE MOCK INTERVIEW STUDIO (Dexter Retro Video-Call Layout) */}
          {activeSession.mode === "mock" && currentQuestion && !activeSession.verdict ? (
            <div className="grid items-start gap-6 lg:grid-cols-[340px_1fr]">
              <div className="space-y-4">
                <DexterAvatar
                  state={dexterState}
                  elapsedSeconds={elapsedSeconds}
                  roleLabel={`${activeSession.calibration.company} Interviewer`}
                />

                <div className="sheet-dossier flex items-center justify-between gap-2 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => speakQuestion(currentQuestion.question_text)}
                    disabled={muted}
                    className="btn-secondary h-8 flex-1 px-2.5 text-[12px]"
                  >
                    <SpeakerHigh size={14} weight="bold" aria-hidden="true" />
                    Replay question
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((prev) => !prev)}
                    className="btn-secondary h-8 px-3 text-[12px]"
                    aria-pressed={muted}
                  >
                    {muted ? (
                      <SpeakerSlash size={14} weight="bold" aria-hidden="true" />
                    ) : (
                      <SpeakerHigh size={14} weight="bold" aria-hidden="true" />
                    )}
                    {muted ? "Muted" : "Mute"}
                  </button>
                </div>

                <p className="rounded-[4px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-[12px] text-[var(--color-muted)]">
                  Voice recommended for realistic practice. Typing fallback is always available on
                  the right.
                </p>
              </div>

              {/* Right Call Panel */}
              <div className="sheet-dossier overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] px-6 py-3">
                  <span className="font-mono-data text-[12px] font-semibold text-[var(--color-ink)]">
                    Question {currentIdx + 1} of {activeSession.questions.length} ·{" "}
                    {currentQuestion.category}
                  </span>
                  <span className="font-mono-data text-[11px] uppercase text-[var(--color-muted)]">
                    {currentQuestion.difficulty}
                  </span>
                </div>

                <div className="space-y-5 p-6">
                  <p className="font-heading text-[22px] leading-[30px] font-semibold text-[var(--color-ink)]">
                    {currentQuestion.question_text}
                  </p>

                  {/* Voice Control + Live Transcript */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={transcribing}
                      onClick={toggleListening}
                      className={
                        isListening
                          ? "btn-primary h-10 px-4 text-[13px]"
                          : "btn-secondary h-10 px-4 text-[13px]"
                      }
                    >
                      {transcribing ? (
                        <TailorLoader size="sm" label="Transcribing your answer..." />
                      ) : isListening ? (
                        <>
                          <MicrophoneSlash size={16} weight="bold" aria-hidden="true" />
                          Stop speaking
                        </>
                      ) : (
                        <>
                          <Microphone size={16} weight="bold" aria-hidden="true" />
                          Click to Speak
                        </>
                      )}
                    </button>
                    {!speechSupported ? (
                      <span className="font-mono-data text-[11px] text-[var(--color-muted)]">
                        Voice recording unavailable in this browser — type below
                      </span>
                    ) : isListening ? (
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-data text-[11px] font-medium text-[var(--color-ok)]">
                          Recording {formatRecordingTimer(recordingSeconds)} — click Stop when done
                        </span>
                        <div
                          aria-label="Microphone input level"
                          className="h-2.5 w-20 overflow-hidden rounded-[2px] border border-[var(--color-border-strong)] bg-[var(--color-paper)]"
                        >
                          <div
                            className="h-full bg-[var(--color-ok)] transition-[width] duration-75"
                            style={{ width: `${Math.max(4, micLevel)}%` }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="mock-answer"
                      className="mb-1 block text-[12px] font-semibold text-[var(--color-ink)]"
                    >
                      Your answer (voice transcript or typed response)
                    </label>
                    <textarea
                      id="mock-answer"
                      rows={5}
                      className="input-dossier w-full px-3 py-2.5 text-[14px] leading-[22px]"
                      placeholder="Speak using Click to Speak or type your response here..."
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {!hasFeedbackForCurrent ? (
                      <button
                        type="button"
                        disabled={submittingAnswer}
                        onClick={() => void handleSubmitAnswer(currentQuestion)}
                        className="btn-primary h-10 px-5 text-[13px]"
                      >
                        {submittingAnswer ? (
                          <TailorLoader size="sm" tone="inverse" label="Dexter is reviewing" />
                        ) : (
                          "Submit answer"
                        )}
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setRetryingCurrent(true);
                            setAnswerText("");
                            setError(null);
                          }}
                          className="btn-secondary h-10 px-4 text-[13px]"
                        >
                          Retry this answer
                        </button>
                        {currentIdx < activeSession.questions.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              stopListening();
                              const nextIdx = currentIdx + 1;
                              setCurrentIdx(nextIdx);
                              setRetryingCurrent(false);
                              setAnswerText("");
                              speakQuestion(activeSession.questions[nextIdx].question_text);
                            }}
                            className="btn-primary h-10 px-5 text-[13px]"
                          >
                            Next question
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={finishing}
                            onClick={() => void handleFinishSession()}
                            className="btn-primary h-10 px-5 text-[13px]"
                          >
                            {finishing ? "Calculating verdict" : "Finish interview"}
                          </button>
                        )}
                      </div>
                    )}

                    {!hasFeedbackForCurrent ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {currentIdx < activeSession.questions.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              stopListening();
                              const nextIdx = currentIdx + 1;
                              setCurrentIdx(nextIdx);
                              setRetryingCurrent(false);
                              setAnswerText("");
                              speakQuestion(activeSession.questions[nextIdx].question_text);
                            }}
                            className="btn-secondary h-9 px-3.5 text-[12px]"
                          >
                            Next question
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={finishing}
                          onClick={() => void handleFinishSession()}
                          className="btn-secondary h-9 px-3.5 text-[12px]"
                        >
                          {finishing ? "Calculating verdict" : "Finish interview"}
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* Structured Evaluation Feedback */}
                  {latestAnswerForCurrent?.feedback ? (
                    <FeedbackCard feedback={latestAnswerForCurrent.feedback} />
                  ) : null}

                  {/* Coaching Hint Drawer */}
                  <details className="border-t border-[var(--color-border)] pt-4 text-[13px]">
                    <summary className="cursor-pointer font-semibold text-[var(--color-accent)]">
                      Reveal rubric &amp; profile-grounded example answer
                    </summary>
                    <QuestionCoachDetails question={currentQuestion} />
                  </details>
                </div>
              </div>
            </div>
          ) : (
            /* TECHNICAL / BEHAVIORAL PREP LIST */
            <div className="space-y-4">
              {activeSession.questions.map((q) => {
                const isOpen = expandedPrepIdx === q.index;
                const latest = activeSession.answers
                  .filter((a) => a.question_index === q.index)
                  .at(-1);
                return (
                  <article key={q.index} className="sheet-dossier overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedPrepIdx(isOpen ? null : q.index)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-4 text-left hover:bg-[var(--color-surface-subtle)]"
                    >
                      <div>
                        <p className="font-mono-data text-[11px] font-medium text-[var(--color-accent)]">
                          Q{q.index + 1} · {q.category} · {q.difficulty}
                        </p>
                        <h3 className="mt-1 font-heading text-[18px] font-semibold text-[var(--color-ink)]">
                          {q.question_text}
                        </h3>
                      </div>
                      <span className="shrink-0 font-mono-data text-[11px] text-[var(--color-muted)]">
                        {isOpen ? "Hide" : "Open"}
                      </span>
                    </button>

                    {isOpen ? (
                      <div className="space-y-4 border-t border-[var(--color-border)] px-6 py-5">
                        <QuestionCoachDetails question={q} />

                        <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
                          <label className="block text-[12px] font-semibold text-[var(--color-ink)]">
                            Practice your answer
                          </label>
                          <textarea
                            rows={3}
                            className="input-dossier w-full px-3 py-2 text-[13px]"
                            value={currentIdx === q.index ? answerText : ""}
                            onFocus={() => setCurrentIdx(q.index)}
                            onChange={(e) => {
                              setCurrentIdx(q.index);
                              setAnswerText(e.target.value);
                            }}
                            placeholder="Write your answer to receive scored feedback..."
                          />
                          <button
                            type="button"
                            disabled={submittingAnswer}
                            onClick={() => void handleSubmitAnswer(q)}
                            className="btn-primary h-9 px-4 text-[12px]"
                          >
                            {submittingAnswer && currentIdx === q.index ? (
                              <TailorLoader size="sm" tone="inverse" label="Evaluating" />
                            ) : (
                              "Evaluate answer"
                            )}
                          </button>
                          {latest?.feedback ? <FeedbackCard feedback={latest.feedback} /> : null}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QuestionCoachDetails({ question }: { question: InterviewQuestion }) {
  return (
    <div className="mt-3 space-y-3 text-[13px] leading-[20px]">
      <div>
        <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
          What is evaluated
        </p>
        <p className="mt-0.5 text-[var(--color-ink-secondary)]">{question.what_is_evaluated}</p>
      </div>
      <div>
        <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
          Suggested structure
        </p>
        <p className="mt-0.5 text-[var(--color-ink-secondary)]">{question.suggested_structure}</p>
      </div>
      <div className="rounded-[4px] border border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] p-3.5">
        <p className="font-mono-data text-[11px] font-semibold text-[var(--color-ok)]">
          Example answer (grounded in your Master Profile)
        </p>
        <p className="mt-1 text-[var(--color-ink)]">{question.example_answer}</p>
        {question.profile_evidence_used.length > 0 ? (
          <p className="mt-2 font-mono-data text-[11px] text-[var(--color-ok)]">
            Cited: {question.profile_evidence_used.join(", ")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function FeedbackCard({
  feedback,
}: {
  feedback: NonNullable<InterviewAnswerRecord["feedback"]>;
}) {
  return (
    <div className="rounded-[6px] border-[1.5px] border-[var(--color-ink)] bg-[var(--color-paper)] p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--color-border)] pb-2.5">
        <h3 className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
          Dexter&apos;s feedback
        </h3>
        <span className="font-sans text-[22px] font-semibold tabular-nums text-[var(--color-ink)]">
          {feedback.overall_score}
          <span className="font-mono-data text-[11px] text-[var(--color-muted)]">/100</span>
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-2 font-mono-data text-[11px] sm:grid-cols-4">
        <div className="rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5">
          <dt className="text-[var(--color-muted)]">Clarity</dt>
          <dd className="font-semibold text-[var(--color-ink)]">{feedback.clarity_score}</dd>
        </div>
        <div className="rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5">
          <dt className="text-[var(--color-muted)]">Depth</dt>
          <dd className="font-semibold text-[var(--color-ink)]">{feedback.technical_depth_score}</dd>
        </div>
        <div className="rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5">
          <dt className="text-[var(--color-muted)]">Structure</dt>
          <dd className="font-semibold text-[var(--color-ink)]">{feedback.structure_score}</dd>
        </div>
        <div className="rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5">
          <dt className="text-[var(--color-muted)]">Profile fit</dt>
          <dd className="font-semibold text-[var(--color-ink)]">{feedback.profile_alignment_score}</dd>
        </div>
      </dl>

      <p className="text-[13px] leading-[20px] text-[var(--color-ink)]">{feedback.summary_feedback}</p>

      <div className="grid gap-3 text-[12px] sm:grid-cols-2">
        {feedback.strengths.length > 0 ? (
          <div>
            <p className="font-mono-data text-[11px] font-semibold text-[var(--color-ok)]">Strengths</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[var(--color-ink-secondary)]">
              {feedback.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {feedback.improvements.length > 0 ? (
          <div>
            <p className="font-mono-data text-[11px] font-semibold text-[var(--color-accent)]">
              To improve
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[var(--color-ink-secondary)]">
              {feedback.improvements.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {feedback.follow_up_question ? (
        <div className="border-t border-[var(--color-border)] pt-2.5 text-[13px]">
          <span className="font-mono-data text-[11px] font-semibold text-[var(--color-info)]">
            Follow-up:
          </span>{" "}
          <span className="text-[var(--color-ink)]">{feedback.follow_up_question}</span>
        </div>
      ) : null}
    </div>
  );
}

function VerdictCard({
  verdict,
  onStartNew,
}: {
  verdict: NonNullable<InterviewSession["verdict"]>;
  onStartNew: () => void;
}) {
  const verdictTone =
    verdict.verdict === "Strong Hire"
      ? "border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
      : verdict.verdict === "Lean Hire"
        ? "border-[var(--color-info-border)] bg-[var(--color-info-surface)] text-[var(--color-info)]"
        : "border-[var(--color-error-border)] bg-[var(--color-error-surface)] text-[var(--color-error)]";

  return (
    <section
      aria-label="Final interview verdict"
      className="panel-dossier p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div>
          <p className="font-mono-data text-[11px] font-semibold text-[var(--color-muted)]">
            Selection readiness verdict ({verdict.answered_count}/{verdict.total_questions} questions answered)
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className={`rounded-[4px] border-[1.5px] px-3 py-1 font-heading text-[18px] font-semibold ${verdictTone}`}>
              {verdict.verdict}
            </span>
          </div>
        </div>

        <div className="text-right">
          <span className="font-sans text-[36px] leading-[38px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--color-ink)]">
            {verdict.readiness_score}%
          </span>
          <p className="font-mono-data text-[11px] text-[var(--color-muted)]">
            Selection readiness
          </p>
        </div>
      </div>

      <p className="max-w-[72ch] text-[14px] leading-[22px] text-[var(--color-ink)]">
        {verdict.summary}
      </p>

      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--color-border)] pt-4">
        <button type="button" onClick={onStartNew} className="btn-primary h-10 px-5 text-[13px]">
          Start New Interview
        </button>
      </div>
    </section>
  );
}
