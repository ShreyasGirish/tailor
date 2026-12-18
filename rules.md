# TAILOR — Engineering, AI & Design Rules

## Stack & Architecture
- Monorepo: `/frontend` (Next.js App Router, TypeScript, Tailwind CSS) and `/backend` (Python 3.11+, FastAPI, Pydantic v2).
- Database & Auth: Supabase (PostgreSQL + Row-Level Security + Supabase Storage for resumes).
- AI Layer: All LLM calls live strictly in `/backend/app/services/ai/`. Never expose API keys or call Gemini from `/frontend`.
- Provider Abstraction: Implement an abstract `AIProvider` base class with a `GeminiProvider` implementation so models can be swapped later.
- Structured Outputs: Every AI service (Resume Parser, JD Analyzer, Resume Tailor, ATS Analyzer, Interview Coach) must return strict Pydantic v2 JSON schemas.

## Zero-Fabrication Rule (Non-Negotiable)
- The user's verified Master Career Profile is the single source of truth.
- AI may rewrite, condense, and reorder facts, but MUST NEVER invent employers, titles, metrics, skills, or degrees.
- Any missing requirement from a Job Description must be flagged as a "Missing / Recommended to Add" gap for the user to supply.

## Anti-Vibecoded UI Rules
- Aesthetic: High-trust, document-first workspace (Linear + Notion + editorial clarity).
- Palette: Paper background (`#FAFAFA`), pure white surfaces (`#FFFFFF`), 1px subtle borders (`#E5E7EB`), ink-black text (`#111827`), muted slate (`#6B7280`), and ONE accent color: Deep Slate Blue (`#1E3A5F`).
- BANNED: Purple/indigo gradients, glowing blobs, glassmorphism, nested cards inside cards, pulsing status dots, pill-badge spam, and generic 3-column Lucide icon feature grids.
- Typography: Plus Jakarta Sans (headings), Inter or Geist (UI/tables), Geist Mono (ATS scores, metrics, dates).
- Icons: Use Phosphor Icons or Tabler Icons sparingly—only where they clarify an action.
- Copy: Concrete verbs only. Never use "Supercharge", "Revolutionize", "Seamless", "Unlock", or "Next-gen".
- States: Every page must include real loading skeletons, empty states, and inline error handling.

## Workflow Rules
- Always create a brief plan Artifact before writing code for a new phase.
- Write and run backend pytest checks and verify the UI in the browser before marking a phase complete.