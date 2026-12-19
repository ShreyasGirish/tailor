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
