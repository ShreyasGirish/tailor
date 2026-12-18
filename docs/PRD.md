# TAILOR — Product Requirements Document (PRD) v1.0

**Product:** TAILOR — AI-powered career copilot  
**Category:** AI CareerTech SaaS  
**Target Market:** Global job seekers (initial release optimized for freshers, working professionals, career switchers, and experienced job seekers)  
**Platform:** Web application (Freemium SaaS)  
**Mission:** Help every job seeker present their real capabilities effectively, understand job requirements, prepare confidently, and manage their job search.  
**Core Value Proposition:** One verified Master Career Profile that powers every job application.

---

## 1. Core Principle (Non-Negotiable)
The **Master Career Profile** is the single source of truth. AI may rewrite, condense, and reorganize verified facts, but it **must never** silently add qualifications, employers, metrics, or achievements.

---

## 2. Functional Requirements

| ID | Module | Priority |
|---|---|---|
| FR-01 | User authentication and onboarding | P0 |
| FR-02 | Master career profile | P0 |
| FR-03 | Resume upload and parsing | P0 |
| FR-04 | Job description analyzer | P0 |
| FR-05 | AI resume builder and tailoring | P0 |
| FR-06 | ATS compatibility analysis | P0 |
| FR-07 | Interview preparation and mock interviews | P0 |
| FR-08 | Application tracker | P0 |
| FR-09 | Company research | P1 |
| FR-10 | Career gap analyzer | P1 |
| FR-11 | Personalized learning roadmap | P1 |
| FR-12 | Subscription and billing | P1 |
| FR-13 | Job discovery and recommendations | P2 |
| FR-14 | Application outcome analytics | P2 |

### P0 Module Specifications
* **FR-01 Auth & Onboarding:** Email/password, Google sign-in, password reset, country/language, career level (Fresher, Working Professional, Career Switcher, Experienced), strict user data isolation.
* **FR-02 Master Career Profile:** Personal info, Education, Experience, Projects, Skills (technical & soft), Certifications, Achievements, Preferences. Supports multiple career directions without duplicating the profile.
* **FR-03 Resume Parsing:** Upload PDF/DOCX → extract sections, dates, and bullets → flag uncertain fields → user reviews and approves before saving to Master Profile.
* **FR-04 Job Description Analyzer:** Input pasted JD, URL, or uploaded doc → extract title, seniority, responsibilities, mandatory skills, preferred skills, education/experience requirements, keywords, and likely interview topics.
* **FR-05 Resume Tailoring Engine:** Compare JD against Master Profile → select relevant evidence → rewrite bullets without changing factual meaning → reorder skills/projects → flag missing info for user to supply → edit and export to ATS-safe PDF and DOCX.
* **FR-06 Transparent ATS Analysis:** Score and explain keyword coverage, required-skill coverage, section completeness, parsing-friendly structure, formatting risks, and missing info. Every score must cite supporting evidence.
* **FR-07 Interview Prep:** Technical, HR/Behavioral, and interactive Mock Interview modes. Each question includes difficulty, evaluation criteria, suggested answer structure, example answer grounded in the candidate's profile, and improvement feedback.
* **FR-08 Application Tracker:** Store company, job title, JD, date, tailored resume version, status (`Saved`, `Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`, `Withdrawn`), interview rounds, notes, and follow-up date.

---

## 3. Data & AI Architecture
* **Core Entities:** `users`, `career_profiles`, `education`, `experience`, `projects`, `skills`, `certifications`, `achievements`, `resumes`, `jobs`, `job_analyses`, `applications`, `interview_sessions`, `interview_answers`.
* **AI Services:** Independent modular services in FastAPI (`ResumeParser`, `JobAnalyzer`, `ResumeTailor`, `ATSAnalyzer`, `InterviewCoach`) behind an abstract `AIProvider` interface (initially backed by Gemini). All outputs validated via strict Pydantic schemas.
* **Stack:** Next.js + TypeScript + Tailwind (Frontend), Python FastAPI (Backend), Supabase PostgreSQL + Auth + Storage, Gemini API.
* **Privacy & Security:** Encrypted transport, Row-Level Security (RLS), user-controlled export/deletion, and zero training on user resumes/interviews without explicit consent.