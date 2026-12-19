# TAILOR — Design System Specification (Warm Print Dossier)

**Aesthetic Direction:** 1980s Braun industrial clarity meets classic printed editorial dossiers. Structure is carried by crisp ink-charcoal rules, warm archival cardstock surfaces, serif display typography, monospaced ledger data, and sparse hard offset shadows—zero blur shadows, zero gradients, zero glassmorphism.

---

## 1. Color Tokens (Exact CSS Variables)

Defined in `/frontend/src/app/globals.css`.

```css
:root {
  /* Core Warm Print Dossier palette */
  --color-paper: #F4EFE6;            /* Warm archival paper canvas */
  --color-surface: #FFFDF8;          /* Crisp ivory cardstock */
  --color-surface-subtle: #EAE3D5;   /* Warm sand recessed/hover surface */
  --color-border: #D6CEC0;           /* 1px subtle internal dividers */
  --color-border-strong: #1C1917;    /* 1.5px ink charcoal primary borders */
  --color-ink: #1C1917;              /* Deep ink primary text */
  --color-ink-secondary: #3F3B36;    /* Supporting body ink */
  --color-muted: #57534E;            /* Warm slate muted text */

  /* Brand & semantic accents */
  --color-accent: #C2410C;           /* Vintage Vermilion / Terracotta */
  --color-accent-hover: #9A3412;     /* Darker pressed vermilion */
  --color-accent-soft: #F9EBE4;      /* Quiet vermilion wash for active nav */

  --color-ok: #166534;               /* Classic Forest (verified badges) */
  --color-ok-surface: #ECFDF5;
  --color-ok-border: #166534;

  --color-info: #1D4ED8;             /* Cobalt (ATS & diff highlights) */
  --color-info-surface: #EFF6FF;
  --color-info-border: #1D4ED8;

  --color-error: #991B1B;
  --color-error-surface: #FEF2F2;
  --color-error-border: #991B1B;

  /* Depth & radii */
  --shadow-offset: 3px 3px 0px #1C1917;
  --shadow-offset-active: 1px 1px 0px #1C1917;
  --radius-sm: 4px;
  --radius-md: 6px;
}
```

### Usage Rules
- **Hard offset shadow restraint:** `box-shadow: 3px 3px 0px #1C1917` (shifting to `1px 1px 0px #1C1917` on press/active) applies ONLY to primary buttons and key interactive panels (e.g., auth card, Resume Tailoring Preview panel). Zero blurred shadows anywhere.
- **Border hierarchy:** Outer structural containers, inputs, and buttons use `1.5px solid #1C1917`. Internal section dividers and ledger rows use `1px solid #D6CEC0`.
- **Semantic accents:** `#C2410C` for primary CTAs, active nav indicator, and key highlights; `#166534` strictly for verified status tags/badges; `#1D4ED8` strictly for ATS scores and resume diff highlights.

---

## 2. Typography

Loaded via `next/font/google` in `/frontend/src/app/layout.tsx`:

| Role | Font Family | Variable | Usage |
|---|---|---|---|
| Headings & Wordmark | `Fraunces` | `--font-fraunces` | Hero headline, page titles (`<h1>`), section titles (`<h2>`), brand wordmark |
| Body / UI / Tables | `Plus Jakarta Sans` | `--font-plus-jakarta-sans` | Navigation, prose, forms, buttons, empty states |
| Data & Tags | `IBM Plex Mono` | `--font-ibm-plex-mono` | ATS scores, metrics, dates, latencies, step markers, status tags |

### Type Scale

| Role | Size / Line Height | Weight | Tracking | Family |
|---|---|---|---|---|
| Hero display | `clamp(34px, 4.4vw, 50px) / 1.08` | `600` | `-0.025em` | Fraunces |
| Page title (`<h1>`) | `28px / 34px` | `600` | `-0.02em` | Fraunces |
| Section title (`<h2>`) | `18px / 24px` | `600` | `-0.015em` | Fraunces |
| Body | `14px / 22px` | `400` | `0` | Plus Jakarta Sans |
| Body small / nav | `13px / 20px` | `400–500` | `0` | Plus Jakarta Sans |
| Mono data / tags | `12px / 16px` | `400–500` | `0.01em` | IBM Plex Mono (`tabular-nums`) |

---

## 3. Layout Shell & Surfaces

- **Spacing:** 4px base grid. Comfortable whitespace, left-aligned prose (`max-w-[68ch]`).
- **Radii:** `4px` on buttons, inputs, tags, and nav items; `6px` on primary sheets and panels.
- **Public Welcome Page (`/`):**
  - Shown to logged-out visitors; logged-in users redirect straight to `/profile`.
  - Top bar (`TAILOR` wordmark left; `Sign in` outline button + `Create account` terracotta primary button right).
  - Asymmetric 2-column editorial hero: serif headline + concise copy + CTAs left; static **Resume Tailoring Preview** panel right showing a Master Profile bullet → tailored diff rewrite with Cobalt highlight and Forest `0 fabricated claims` tag.
  - Horizontal **Product-Truth Ledger Strip** with `1px solid #D6CEC0` dividers (`0`, `1 -> N`, `PDF + DOCX`, `4`).
  - Compact **3-Step Workflow Strip** (`01 Verify Master Profile`, `02 Analyze Job Description`, `03 Tailor, Check ATS & Prepare`).
- **Authenticated Workspace:**
  - `240px` fixed left sidebar on `#FFFDF8` with `1.5px solid #1C1917` right border; collapsible drawer on mobile.
  - Active nav item gets `#F9EBE4` wash, `3px` left terracotta bar `#C2410C`, and crisp ink text.
  - Main canvas on `#F4EFE6`, single ivory cardstock sheet (`#FFFDF8`, `1.5px solid #1C1917`, `border-radius: 6px`) with `1px solid #D6CEC0` internal dividers.
  - Dev footer on `#FFFDF8` with `1.5px solid #1C1917` top rule, static status square (zero pulsing), `IBM Plex Mono` telemetry, and `Recheck` button.

---

## 4. Icons, States & Motion

- **Icons:** `@phosphor-icons/react` sparingly for navigation and clarifying actions. Never decorative feature-card icon tiles.
- **States:** Flat `#EAE3D5` skeletons, honest empty states, and bordered inline error notices (`#FEF2F2` / `#991B1B`).
- **Motion:** Only crisp tactile press shifts on offset buttons and drawer open/close. Respects `prefers-reduced-motion`.
- **Copy:** Concrete verbs only; banned words: `Supercharge`, `Revolutionize`, `Seamless`, `Unlock`, `Next-gen`.
