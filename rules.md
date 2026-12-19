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

## Warm Print Dossier UI Rules
- Aesthetic: Classic printed editorial dossier meets 1980s Braun industrial clarity (tactile, archival, high-trust). NOT neon synthwave, NOT CRT scanlines, NOT pixel-art slop.
- Palette:
  - Canvas background: Warm archival paper (`#F4EFE6`)
  - Primary surface / Cards: Crisp ivory cardstock (`#FFFDF8`)
  - Secondary / Recessed surface: Warm sand (`#EAE3D5`)
  - Primary borders: `1.5px solid #1C1917` (ink charcoal) on primary containers, inputs, and buttons
  - Internal dividers: `1px solid #D6CEC0`
  - Primary text: Deep ink (`#1C1917`)
  - Muted text: Warm slate (`#57534E`)
  - Primary accent: Vintage Vermilion / Terracotta (`#C2410C`) for primary CTAs, active nav indicators, and key highlights
  - Secondary accents: Classic Forest (`#166534`) for verified badges and Cobalt (`#1D4ED8`) for ATS/diff highlights
- Depth: Flat surfaces with a crisp hard offset shadow (`box-shadow: 3px 3px 0px #1C1917`, shifting to `1px 1px 0px #1C1917` on active/press) ONLY on primary buttons and key interactive panels. Zero blur shadows, zero gradients, zero glassmorphism.
- Border radius: Tight tactile corners (`4px`–`6px` max).
- BANNED: Purple/indigo gradients, neon accents, blur drop-shadows, glowing blobs, glassmorphism, nested cards inside cards, pulsing status dots, pill-badge spam, and generic 3-column Lucide icon feature grids.
- Typography (`next/font/google`): `Fraunces` (headings), `Plus Jakarta Sans` (body/UI/tables), `IBM Plex Mono` (ATS scores, metrics, dates, status tags).
- Icons: Use Phosphor Icons sparingly—only where they clarify an action.
- Copy: Concrete verbs only. Never use "Supercharge", "Revolutionize", "Seamless", "Unlock", or "Next-gen".
- States: Every page must include real loading skeletons, empty states, and inline error handling.

## Workflow Rules
- Always create a brief plan Artifact before writing code for a new phase.
- Write and run backend pytest checks and verify the UI in the browser before marking a phase complete.
