export type CareerLevel =
  | "Fresher"
  | "Working Professional"
  | "Career Switcher"
  | "Experienced";

export const CAREER_LEVELS: readonly CareerLevel[] = [
  "Fresher",
  "Working Professional",
  "Career Switcher",
  "Experienced",
] as const;

export type SkillCategory = "technical" | "soft" | "tool" | "language";
export type SkillProficiency = "beginner" | "intermediate" | "advanced" | "expert";

export type ProfileSectionName =
  | "education"
  | "experience"
  | "projects"
  | "skills"
  | "certifications"
  | "achievements";

export interface UserMe {
  id: string;
  email: string;
  full_name: string | null;
  country: string | null;
  language: string;
  career_level: CareerLevel | null;
  onboarding_completed: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface OnboardingPayload {
  full_name: string;
  country: string;
  language: string;
  career_level: CareerLevel;
}

export interface CareerProfile {
  id?: string | null;
  user_id?: string | null;
  full_name?: string | null;
  headline?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  linkedin_url?: string | null;
  github_url?: string | null;
  portfolio_url?: string | null;
  summary?: string | null;
  target_roles: string[];
  preferred_locations: string[];
  work_authorization?: string | null;
  availability?: string | null;
  updated_at?: string | null;
}

export interface EducationInput {
  institution: string;
  degree: string;
  field_of_study?: string | null;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  grade?: string | null;
  highlights?: string[];
  sort_order?: number;
}

export interface EducationRecord extends EducationInput {
  id: string;
  user_id: string;
  highlights: string[];
  is_current: boolean;
  sort_order: number;
}

export interface ExperienceInput {
  company: string;
  title: string;
  employment_type?: string | null;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  bullets?: string[];
  skills_used?: string[];
  sort_order?: number;
}

export interface ExperienceRecord extends ExperienceInput {
  id: string;
  user_id: string;
  is_current: boolean;
  bullets: string[];
  skills_used: string[];
  sort_order: number;
}

export interface ProjectInput {
  name: string;
  role?: string | null;
  description?: string | null;
  url?: string | null;
  repo_url?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  technologies?: string[];
  bullets?: string[];
  sort_order?: number;
}

export interface ProjectRecord extends ProjectInput {
  id: string;
  user_id: string;
  technologies: string[];
  bullets: string[];
  sort_order: number;
}

export interface SkillInput {
  name: string;
  category: SkillCategory;
  proficiency?: SkillProficiency | null;
  years_experience?: number | null;
}

export interface SkillRecord extends SkillInput {
  id: string;
  user_id: string;
}

export interface CertificationInput {
  name: string;
  issuer?: string | null;
  issue_date?: string | null;
  expiry_date?: string | null;
  credential_id?: string | null;
  credential_url?: string | null;
}

export interface CertificationRecord extends CertificationInput {
  id: string;
  user_id: string;
}

export interface AchievementInput {
  title: string;
  issuer?: string | null;
  date?: string | null;
  description?: string | null;
}

export interface AchievementRecord extends AchievementInput {
  id: string;
  user_id: string;
}

export interface MasterProfile {
  profile: CareerProfile;
  education: EducationRecord[];
  experience: ExperienceRecord[];
  projects: ProjectRecord[];
  skills: SkillRecord[];
  certifications: CertificationRecord[];
  achievements: AchievementRecord[];
}

export interface UncertainField {
  field_path: string;
  extracted_value: string | null;
  reason: string;
  confidence: "low" | "medium";
}

export interface ParsedResumeDraft {
  personal: Partial<CareerProfile>;
  education: EducationInput[];
  experience: ExperienceInput[];
  projects: ProjectInput[];
  skills: SkillInput[];
  certifications: CertificationInput[];
  achievements: AchievementInput[];
  uncertain_fields: UncertainField[];
}

export type ResumeStatus =
  | "uploading"
  | "parsed"
  | "pending_review"
  | "approved"
  | "failed";

export interface ResumeRecord {
  id: string;
  user_id: string;
  kind: "uploaded" | "tailored";
  title: string;
  file_name: string | null;
  mime_type: string | null;
  storage_path: string | null;
  file_size_bytes: number | null;
  parsed_data: ParsedResumeDraft | null;
  uncertain_fields: UncertainField[];
  status: ResumeStatus;
  error_message: string | null;
  approved_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface OutreachKit {
  linkedin_dm: string;
  cold_email_subject: string;
  cold_email_body: string;
}

export interface ResumeApprovePayload {
  personal?: Partial<CareerProfile> | null;
  education: EducationInput[];
  experience: ExperienceInput[];
  projects: ProjectInput[];
  skills: SkillInput[];
  certifications: CertificationInput[];
  achievements: AchievementInput[];
}

export interface ResumeApproveResponse {
  resume_id: string;
  status: ResumeStatus;
  saved_counts: Record<string, number>;
}

// ============================================================================
// Phase 3: Job Analysis (FR-04), Tailoring (FR-05), and ATS Analysis (FR-06)
// ============================================================================

export interface JobAnalysisResult {
  job_title: string;
  company_name: string | null;
  seniority_level: string | null;
  responsibilities: string[];
  mandatory_skills: string[];
  preferred_skills: string[];
  education_requirements: string[];
  experience_requirements: string[];
  important_keywords: string[];
  likely_interview_topics: string[];
}

export interface JobWithAnalysis {
  id: string;
  user_id: string;
  company: string | null;
  title: string;
  location: string | null;
  source_url: string | null;
  raw_description: string;
  analysis: JobAnalysisResult;
  analysis_id: string | null;
  created_at: string | null;
}

export interface TailoredBullet {
  source_id: string;
  original_text: string;
  tailored_text: string;
  matched_keywords: string[];
}

export interface TailoredExperience {
  source_id: string;
  company: string;
  title: string;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  bullets: TailoredBullet[];
}

export interface TailoredProject {
  source_id: string;
  name: string;
  role: string | null;
  url: string | null;
  technologies: string[];
  bullets: TailoredBullet[];
}

export interface TailoredEducation {
  source_id: string;
  institution: string;
  degree: string;
  field_of_study: string | null;
  start_date: string | null;
  end_date: string | null;
  grade: string | null;
}

export interface TailoredCertification {
  source_id: string;
  name: string;
  issuer: string | null;
  issue_date: string | null;
}

export interface TailoredAchievement {
  source_id: string;
  title: string;
  date: string | null;
  description: string | null;
}

export interface MissingGap {
  requirement: string;
  category: "mandatory_skill" | "preferred_skill" | "experience" | "education" | "keyword";
  reason: string;
  suggestion_for_user: string;
}

export interface TailoredResumeDraft {
  full_name: string;
  headline: string;
  email: string | null;
  phone: string | null;
  location: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  summary: string;
  skills: string[];
  experience: TailoredExperience[];
  projects: TailoredProject[];
  education: TailoredEducation[];
  certifications: TailoredCertification[];
  achievements: TailoredAchievement[];
  missing_gaps: MissingGap[];
}

export interface ATSDimensionScore {
  name: string;
  score: number;
  weight: number;
  explanation: string;
  matched_evidence: string[];
  missing_evidence: string[];
}

export interface ATSAnalysisResult {
  overall_score: number;
  keyword_coverage: ATSDimensionScore;
  required_skill_match: ATSDimensionScore;
  section_completeness: ATSDimensionScore;
  parsing_structure: ATSDimensionScore;
  formatting_risks: string[];
  missing_information: string[];
  notes: string[];
}

export interface TailoredResumeResponse {
  id: string;
  job_id: string;
  title: string;
  tailored_resume: TailoredResumeDraft;
  ats_analysis: ATSAnalysisResult;
  baseline_ats?: ATSAnalysisResult | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface OutreachKit {
  linkedin_dm: string;
  cold_email_subject: string;
  cold_email_body: string;
}

// ============================================================================
// Phase 4: Interview Prep (FR-07) & Application Tracker (FR-08)
// ============================================================================

export type InterviewMode = "technical" | "behavioral" | "mock";
export type InterviewRoundType = "full_mock" | "resume" | "hr_behavioral" | "technical";
export type DBDifficulty = "easy" | "medium" | "hard";
export type InterviewSessionStatus = "active" | "completed" | "archived";
export type InterviewDifficultyTier = "Entry" | "Moderate" | "Challenging" | "Bar-Raiser";
export type CalibrationSource =
  | "user_pasted_experience"
  | "public_company_pattern"
  | "role_benchmark";

export interface CompanyCalibration {
  company: string;
  role: string;
  difficulty_level: InterviewDifficultyTier;
  typical_rounds: string[];
  focus_areas: string[];
  interview_style: string;
  source_basis: CalibrationSource;
  source_note: string;
}

export interface InterviewQuestion {
  index: number;
  category: string;
  difficulty: DBDifficulty;
  question_text: string;
  what_is_evaluated: string;
  suggested_structure: string;
  example_answer: string;
  profile_evidence_used: string[];
}

export interface AnswerEvaluation {
  overall_score: number;
  clarity_score: number;
  technical_depth_score: number;
  structure_score: number;
  profile_alignment_score: number;
  summary_feedback: string;
  strengths: string[];
  improvements: string[];
  follow_up_question: string | null;
}

export interface InterviewAnswerRecord {
  id: string;
  session_id: string;
  question_index: number;
  question_text: string;
  answer_text: string;
  feedback: AnswerEvaluation | null;
  created_at: string | null;
}

export type VerdictTier =
  | "Strong Hire"
  | "Lean Hire"
  | "Borderline / Needs Practice"
  | "Not Ready Yet";

export interface InterviewVerdict {
  verdict: VerdictTier;
  readiness_score: number;
  answered_count: number;
  total_questions: number;
  clarity_avg: number;
  technical_depth_avg: number;
  structure_avg: number;
  profile_alignment_avg: number;
  top_strengths: string[];
  key_gaps: string[];
  summary: string;
}

export interface InterviewSession {
  id: string;
  user_id: string;
  job_id: string | null;
  mode: InterviewMode;
  round_type?: InterviewRoundType;
  difficulty: DBDifficulty;
  title: string;
  status: InterviewSessionStatus;
  calibration: CompanyCalibration;
  questions: InterviewQuestion[];
  answers: InterviewAnswerRecord[];
  verdict?: InterviewVerdict | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface OutreachKit {
  linkedin_dm: string;
  cold_email_subject: string;
  cold_email_body: string;
}

export type ApplicationStatus =
  | "Saved"
  | "Applied"
  | "Assessment"
  | "Interview"
  | "Offer"
  | "Rejected"
  | "Withdrawn";

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  "Saved",
  "Applied",
  "Assessment",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
] as const;

export interface InterviewRoundItem {
  name: string;
  date?: string | null;
  outcome?: string | null;
  notes?: string | null;
}

export interface ApplicationRecord {
  id: string;
  user_id: string;
  job_id: string | null;
  resume_id: string | null;
  company: string;
  job_title: string;
  status: ApplicationStatus;
  applied_date: string | null;
  follow_up_date: string | null;
  interview_rounds: InterviewRoundItem[];
  notes: string | null;
  job_description_preview: string | null;
  resume_title: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface OutreachKit {
  linkedin_dm: string;
  cold_email_subject: string;
  cold_email_body: string;
}
