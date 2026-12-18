# TAILOR — System Architecture

**Version:** 1.0 (Phase 1 Foundation)  
**Source of Truth:** `docs/PRD.md`, `rules.md`

---

## 1. Architectural Principles

1. **Single Source of Truth (Zero Fabrication):** The user's verified Master Career Profile is authoritative. AI services may rewrite, condense, and reorder facts, but cannot add employers, titles, dates, degrees, skills, or metrics. Missing job requirements are emitted strictly as explicit gap flags for the user to supply.
2. **Backend-Only AI Boundary:** All LLM calls and provider credentials reside exclusively in `/backend/app/services/ai/`. The frontend never imports AI SDKs or holds API keys.
3. **Provider Abstraction:** Every AI service depends on the abstract `AIProvider` interface (`app/services/ai/base.py`), not directly on a vendor SDK. `GeminiProvider` (`app/services/ai/gemini.py`) is the default implementation using `google-genai` Interactions API with `store=False` for privacy.
4. **Strict Structured Outputs:** Every AI operation accepts typed Pydantic v2 inputs and validates responses against strict Pydantic v2 JSON schemas before returning data to API routes or persisting records.
5. **User Data Isolation:** Production persistence uses Supabase PostgreSQL with Row-Level Security (RLS) scoped to `auth.uid()`, plus private Supabase Storage buckets for uploaded resume files.

---

## 2. Monorepo Folder Structure

```text
tailor/
├── docs/
│   ├── PRD.md                   # Product requirements (v1.0)
│   ├── Architecture.md          # This document
│   └── Design.md                # Exact design tokens and UI rules
├── rules.md                     # Engineering, AI, and design constraints
├── backend/
│   ├── .env.example             # Environment variable template (no secrets)
│   ├── pyproject.toml           # Tooling & pytest configuration
│   ├── requirements.txt         # Python dependencies
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py              # FastAPI app factory, CORS, router registration
│   │   ├── core/
│   │   │   ├── __init__.py
│   │   │   └── config.py        # Pydantic Settings loader
│   │   ├── api/                 # Versioned route modules (Phase 2+)
│   │   │   └── __init__.py
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── health.py        # HealthResponse schema
│   │   │   └── ai.py            # Shared AI request/metadata schemas
│   │   └── services/
│   │       ├── __init__.py
│   │       └── ai/
│   │           ├── __init__.py
│   │           ├── base.py      # Abstract AIProvider base class + errors
│   │           ├── gemini.py    # GeminiProvider skeleton (google-genai)
│   │           └── factory.py   # Provider selector from Settings
│   └── tests/
│       ├── __init__.py
│       └── test_health.py       # /health, CORS, and AIProvider tests
└── frontend/
    ├── .env.example             # NEXT_PUBLIC_API_URL template
    ├── next.config.ts
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── app/
        │   ├── globals.css      # Exact design system tokens and base rules
        │   ├── layout.tsx       # Fonts (Plus Jakarta Sans, Inter, Geist Mono) + AppShell
        │   ├── page.tsx         # Redirects to /profile (default workspace)
        │   ├── profile/
        │   │   └── page.tsx     # Master Career Profile workspace
        │   ├── job-tailor/
        │   │   └── page.tsx     # JD Analyzer, tailoring & ATS analysis workspace
        │   ├── interview-prep/
        │   │   └── page.tsx     # Technical, behavioral & mock interview workspace
        │   └── applications/
        │       └── page.tsx     # Application tracker workspace
        ├── components/
        │   ├── AppShell.tsx     # Fixed sidebar + main canvas + dev footer
        │   ├── Sidebar.tsx      # Primary navigation + mobile drawer
        │   ├── DevFooter.tsx    # Live backend /health status footer
        │   └── ui/
        │       ├── EmptyState.tsx
        │       ├── InlineError.tsx
        │       ├── PageHeader.tsx
        │       └── Skeleton.tsx
        └── lib/
            ├── api.ts           # Typed backend fetch helpers
            └── navigation.ts    # Single navigation definition
```

### Planned Backend AI Service Modules (Phase 2+)

Located under `/backend/app/services/ai/`:
- `resume_parser.py` (`ResumeParser`): PDF/DOCX text → structured profile draft + uncertain-field flags.
- `job_analyzer.py` (`JobAnalyzer`): JD text/URL/doc → structured requirements, mandatory vs. preferred skills, keywords, interview topics.
- `resume_tailor.py` (`ResumeTailor`): JD analysis + verified Master Profile → reordered/rewritten draft + explicit missing-requirement gaps.
- `ats_analyzer.py` (`ATSAnalyzer`): tailored draft + JD analysis → cited coverage scores, structure checks, formatting risks.
- `interview_coach.py` (`InterviewCoach`): JD + Master Profile → grounded questions, rubrics, answer structures, feedback.

---

## 3. API Contract

Base URL (local dev): `http://localhost:8000`  
Content-Type: `application/json` (except multipart resume uploads in Phase 2+)

### Active Endpoints (Phase 1)

#### `GET /health`
Reports live API liveness, version, active AI provider configuration, and UTC timestamp. Does not trigger billable LLM calls or leak secrets.

**Response `200 OK`:**
```json
{
  "status": "ok",
  "service": "tailor-api",
  "version": "0.1.0",
  "environment": "development",
  "ai_provider": "gemini",
  "ai_configured": false,
  "timestamp": "2026-12-18T16:25:00Z"
}
```

| Field | Type | Description |
|---|---|---|
| `status` | `"ok" \| "degraded"` | Process health status |
| `service` | `string` | Service identifier (`tailor-api`) |
| `version` | `string` | Semantic API version |
| `environment` | `string` | Runtime environment (`development`, `staging`, `production`) |
| `ai_provider` | `string` | Active provider slug from `AI_PROVIDER` setting |
| `ai_configured` | `boolean` | Whether required credentials are present (never returns the key) |
| `timestamp` | `string` | ISO-8601 UTC timestamp |

### Planned P0 Endpoints (Phase 2+)

| Domain | Method & Path | Purpose | PRD Ref |
|---|---|---|---|
| Profile | `GET /api/v1/profile` | Read verified Master Career Profile | FR-02 |
| Profile | `PUT /api/v1/profile` | Update Master Career Profile sections | FR-02 |
| Resume Parsing | `POST /api/v1/resumes/parse` | Upload PDF/DOCX and return reviewable draft | FR-03 |
| Resume Parsing | `POST /api/v1/resumes/{id}/approve` | Commit user-approved parsed fields to Master Profile | FR-03 |
| Jobs | `POST /api/v1/jobs/analyze` | Parse JD text, URL, or file into structured requirements | FR-04 |
| Jobs | `GET /api/v1/jobs/{id}` | Retrieve saved JD analysis | FR-04 |
| Tailoring | `POST /api/v1/resumes/tailor` | Generate grounded tailored resume + gap list | FR-05 |
| Tailoring | `POST /api/v1/resumes/{id}/export` | Export ATS-safe PDF or DOCX | FR-05 |
| ATS | `POST /api/v1/ats/analyze` | Return evidence-cited ATS breakdown | FR-06 |
| Interviews | `POST /api/v1/interviews/sessions` | Start technical, behavioral, or mock session | FR-07 |
| Interviews | `POST /api/v1/interviews/sessions/{id}/answer` | Evaluate candidate answer against profile evidence | FR-07 |
| Applications | `GET /api/v1/applications` | List tracked applications and statuses | FR-08 |
| Applications | `POST /api/v1/applications` | Create application entry | FR-08 |
| Applications | `PATCH /api/v1/applications/{id}` | Update status, rounds, notes, follow-up date | FR-08 |

---

## 4. Data Flow

```mermaid
flowchart LR
    U["User Browser (Next.js)"]
    API["FastAPI Backend"]
    AUTH["Supabase Auth (JWT)"]
    DB["Supabase PostgreSQL (RLS)"]
    ST["Supabase Storage (Resumes)"]
    AIP["AIProvider Interface"]
    GEM["GeminiProvider (google-genai)"]

    U -->|"HTTPS + Bearer JWT"| API
    U -->|"Sign in / Session"| AUTH
    API -->|"Verify JWT & scope user_id"| AUTH
    API -->|"Typed CRUD (RLS)"| DB
    API -->|"Private file upload/read"| ST
    API -->|"Domain prompt + Pydantic schema"| AIP
    AIP -->|"store=False JSON schema request"| GEM
    GEM -->|"Validated Pydantic v2 output"| AIP
```

### Phase 1 Live Verification Flow

```mermaid
sequenceDiagram
    participant F as Next.js DevFooter
    participant B as FastAPI /health
    participant S as Settings

    F->>B: GET {NEXT_PUBLIC_API_URL}/health
    B->>S: Read environment & ai_provider flags
    S-->>B: Config snapshot (no secret values)
    B-->>F: 200 OK HealthResponse JSON
    F->>F: Render status, version, provider & round-trip ms
```

---

## 5. Planned Core Data Entities (PRD Section 3)

All user-owned tables will enforce `user_id` foreign keys and Supabase RLS policies (`auth.uid() = user_id`):

- Identity & Profile: `users`, `career_profiles`, `education`, `experience`, `projects`, `skills`, `certifications`, `achievements`
- Documents & Jobs: `resumes`, `jobs`, `job_analyses`
- Search & Prep: `applications`, `interview_sessions`, `interview_answers`

---

## 6. Security, Privacy & Configuration

- **CORS:** Restricted explicitly via `ALLOWED_ORIGINS` (comma-separated origins, default `http://localhost:3000`). Wildcard `*` is disallowed in production.
- **Secrets Management:** Backend reads `GEMINI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` exclusively from server environment variables. `.env` files are gitignored; `.env.example` documents required keys.
- **Zero-Retention AI Default:** `GeminiProvider` passes `store=False` on Interactions API requests so candidate resumes and interview answers are not retained server-side by default.
