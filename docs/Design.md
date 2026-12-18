# TAILOR — Design System Specification

**Aesthetic Direction:** High-trust, document-first workspace combining editorial calm with operational clarity (Linear + Notion). Structure is carried by typography, alignment, whitespace, and 1px hairline rules rather than shadows, gradients, or decorative cards.

---

## 1. Color Tokens (Exact CSS Variables)

Defined in `/frontend/src/app/globals.css`. No gradients, no purple/indigo hues, no glassmorphism.

```css
:root {
  /* Core palette (from rules.md) */
  --color-paper: #FAFAFA;            /* App canvas background */
  --color-surface: #FFFFFF;          /* Document sheets, sidebar, inputs */
  --color-surface-subtle: #F3F4F6;   /* Hover rows, skeleton base */
  --color-border: #E5E7EB;           /* 1px hairline dividers and frames */
  --color-border-strong: #D1D5DB;    /* Input focus/active neutral edge */
  --color-ink: #111827;              /* Primary headings and body text */
  --color-ink-secondary: #374151;    /* Supporting body copy */
  --color-muted: #6B7280;            /* Secondary labels, metadata, captions */

  /* Single brand accent: Deep Slate Blue */
  --color-accent: #1E3A5F;           /* Primary buttons, active nav rail, focus ring */
  --color-accent-hover: #162C49;     /* Pressed/hover state of #1E3A5F */
  --color-accent-soft: rgba(30, 58, 95, 0.06); /* Quiet active nav wash */

  /* Semantic state colors (muted, non-glowing, functional only) */
  --color-ok: #166534;
  --color-ok-surface: #F0FDF4;
  --color-ok-border: #BBF7D0;
  --color-error: #991B1B;
  --color-error-surface: #FEF2F2;
  --color-error-border: #FECACA;
}
```

### Usage Rules
- **One accent rule:** Only `#1E3A5F` (and its hover/soft wash) may be used for brand emphasis, primary actions, active navigation state, and keyboard focus outlines.
- **No decorative status color:** Green (`--color-ok`) and red (`--color-error`) appear strictly for live system/validation outcomes (e.g., backend connected vs. unreachable, inline form errors).
- **No shadows for structure:** Surfaces sit flat on `#FAFAFA` framed by `1px solid var(--color-border)`.

---

## 2. Typography

Loaded via `next/font/google` in `/frontend/src/app/layout.tsx` and mapped to CSS variables:

| Role | Font Family | Variable | Usage |
|---|---|---|---|
| Headings & Wordmark | `Plus Jakarta Sans` | `--font-heading` | Page titles, section titles, brand wordmark |
| UI & Prose | `Inter` | `--font-sans` | Navigation, body text, tables, forms, empty states |
| Data & Metrics | `Geist Mono` | `--font-mono` | ATS scores, dates, latencies, API version, status metadata |

### Type Scale

| Token | Size / Line Height | Weight | Tracking | Family | Usage |
|---|---|---|---|---|---|
| `page-title` | `24px / 32px` | `600` | `-0.02em` | Plus Jakarta Sans | One per page (`<h1>`) |
| `section-title` | `16px / 24px` | `600` | `-0.01em` | Plus Jakarta Sans | Document section headers (`<h2>`) |
| `subheading` | `14px / 20px` | `600` | `0` | Inter | Table headers, list group labels |
| `body` | `14px / 22px` | `400` | `0` | Inter | Default prose (max width `68ch`) |
| `body-sm` | `13px / 20px` | `400` | `0` | Inter | Sidebar items, secondary descriptions, helper text |
| `caption` | `12px / 18px` | `400` | `0` | Inter | Field hints, footer metadata |
| `mono-data` | `12px / 16px` | `400–500` | `0` | Geist Mono | Scores, timestamps, latency (`tabular-nums`) |

### Typographic Restraint
- Sentence case for all labels, nav items, buttons, and table headers.
- Do **not** use tracked-out ALL-CAPS eyebrow labels above headings.
- Do **not** highlight a single word inside a headline with accent color or italics.
- Do **not** join metadata with middle dots (`A · B · C`) or append `→` arrows to buttons/links.
- Enforce `max-w-[68ch]` on prose paragraphs for comfortable reading.

---

## 3. Spacing, Radius & Layout Shell

### Spacing Scale (4px base grid)

| Token | Value | Primary Use |
|---|---|---|
| `--space-1` | `4px` | Icon-to-label tight gap |
| `--space-2` | `8px` | Inline control gaps, compact row padding |
| `--space-3` | `12px` | Sidebar item padding, stacked field spacing |
| `--space-4` | `16px` | Default container gap |
| `--space-6` | `24px` | Sheet internal padding, section divider spacing |
| `--space-8` | `32px` | Main workspace horizontal padding, header-to-body gap |
| `--space-10` | `40px` | Desktop top padding inside main canvas |

### Border Radius
- Controls & nav items: `6px` (`--radius-sm`)
- Document sheets & containers: `8px` (`--radius-md`)
- Skeleton lines: `4px`

### App Shell Layout

```text
┌───────────────────┬──────────────────────────────────────────────┐
│ TAILOR            │  Page title                    [Primary CTA] │
│                   ├──────────────────────────────────────────────┤
│  Profile          │                                              │
│  Job Tailor       │  Single white document sheet                 │
│  Interview Prep   │  (border: 1px solid #E5E7EB, max-w-4xl)      │
│  Applications     │  Left-aligned content, generous whitespace.  │
│                   │  No nested cards inside cards.               │
│                   │                                              │
│                   │                                              │
│  Single source    ├──────────────────────────────────────────────┤
│  of truth note    │  Backend: Connected  v0.1.0  gemini   14ms   │
└───────────────────┴──────────────────────────────────────────────┘
      240px                         flex-1 (#FAFAFA)
```

- **Sidebar (`240px` fixed on `>= 768px`, slide-over drawer on mobile):** Background `#FFFFFF`, right border `1px solid #E5E7EB`. Active item receives a `2px` left bar in `#1E3A5F`, subtle wash `--color-accent-soft`, and `#111827` medium text.
- **Main canvas:** Background `#FAFAFA`, flex column filling `min-h-dvh`.
- **Content column:** Left-aligned inside main canvas, `max-w-[960px]`, padding `32px` (`20px` on mobile).
- **Document sheet:** One primary white surface (`#FFFFFF`, `1px solid #E5E7EB`, `border-radius: 8px`) per workspace view. Sections inside the sheet are separated with `1px solid #E5E7EB` horizontal dividers (`border-t`), **never** nested bordered boxes.
- **Dev footer:** Fixed at the bottom of the main column (`border-t border-[#E5E7EB]`, background `#FFFFFF`, height `40px` desktop). Displays live `/health` status using a static `6px` rounded square indicator (no animation or pulse), Geist Mono metadata (`tabular-nums`), loading skeleton on initial check, and inline error message + `Retry` button on failure.

---

## 4. Icons

- Library: `@phosphor-icons/react` (regular weight by default, fill weight only when signaling active state if needed).
- Used sparingly: strictly for sidebar navigation items and functional action controls (e.g., menu toggle, retry, upload). Never used as decorative feature-card tiles.
- Size: `16px` inline with `13px–14px` text; stroke matches inherited text color.

---

## 5. Required UI States

Every page and data region must explicitly handle:

1. **Loading skeleton:** Flat `#F3F4F6` rectangles matching final layout geometry with subtle opacity transition (respects `prefers-reduced-motion`). No spinner walls.
2. **Empty state:** Plain explanation of what lives in the view and one concrete next action (disabled or clearly labeled if dependent on a later phase). Zero fake placeholder metrics or fictional users.
3. **Inline error:** Bordered notice using `--color-error-surface` and `--color-error-border` stating what failed and how to recover (e.g., `Retry` button). Never apologetic or vague.

---

## 6. Motion & Accessibility

- Motion only answers user interaction (drawer open/close, hover color shift, focus ring transition). Zero page-load slide-in cascades or pulsing status indicators.
- `@media (prefers-reduced-motion: reduce)` disables all transitions and animations.
- Visible keyboard focus ring on all interactive elements: `2px solid #1E3A5F` with `2px` offset.
- Minimum body contrast ratio `>= 4.5:1` (`#111827` on `#FFFFFF` = `17.7:1`; `#6B7280` on `#FFFFFF` = `4.83:1`; `#1E3A5F` on `#FFFFFF` = `11.5:1`).

---

## 7. Copywriting Rules

- **Banned words:** `Supercharge`, `Revolutionize`, `Seamless`, `Unlock`, `Next-gen`, `Elevate`, `Empower`.
- **Use concrete verbs:** `Upload resume`, `Analyze job description`, `Save profile`, `Export PDF`, `Retry check`.
- **Be honest about state:** Empty workspaces clearly state that real verified user data will populate them, with no invented stats.
