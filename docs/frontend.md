# Frontend

Three Next.js 16 / React 19 / Tailwind 4 apps share one design system, `@repo/ui`. Every screen is built
from its tokens and components; app code contains no hex colours and no one-off CSS classes.

| App | Port | What it is |
|---|---|---|
| `apps/hr-dashboard` | 3002 | Recruiter console: auth, onboarding, jobs, pipelines, applications, review, audit, team, settings |
| `apps/candidate-portal` | 3003 | The account-less interview, opened from a tokenized link |
| `apps/marketing` | 3001 | Public landing page |
| `packages/ui` | — | Tokens, theme and components used by all three |

The design decisions behind this are in [frontend-redesign-plan.md](frontend-redesign-plan.md).

## Using the design system in an app

```css
/* src/app/globals.css */
@import "tailwindcss";
@import "@repo/ui/styles/tokens.css";
```

```tsx
// src/app/layout.tsx
import { ThemeProvider, ThemeScript } from "@repo/ui/theme";
import { firaCode, jakarta } from "@/lib/fonts"; // next/font/local, self-hosted

<html lang="en" className={`${jakarta.variable} ${firaCode.variable}`} suppressHydrationWarning>
  <head><ThemeScript /></head>
  <body><ThemeProvider>{children}</ThemeProvider></body>
</html>
```

`tokens.css` also registers `@source` for the package, so Tailwind generates the classes used inside the
shared components. Components are imported one file at a time: `import { Button } from "@repo/ui/button"`.

## Tokens

Use the semantic utility, never the raw colour. Values switch with `[data-theme="dark"]`; light is the default.

| Utility | Use |
|---|---|
| `bg-bg`, `bg-surface`, `bg-surface-2`, `bg-surface-hover` | Page, cards, inset areas, hover |
| `text-fg`, `text-muted-fg`, `text-subtle-fg` | Body text, secondary text, hints and placeholders |
| `border-border`, `border-border-strong`, `border-input` | Dividers, emphasised edges, form controls (3:1) |
| `bg-primary`, `text-on-primary`, `text-primary` | Primary actions and links |
| `ai`, `success`, `warning`, `danger` | AI-authored content, pass/completed, needs review, fail/destructive |
| `bg-{tone}-subtle` + `text-{tone}-fg` | Tinted chips and badges. Always pair a tint with the `-fg` text shade: the plain tone is below 4.5:1 on its own tint in light mode |
| `font-sans`, `font-mono`, `tabular` | Plus Jakarta Sans, Fira Code, tabular numbers for scores and counts |

Rules that keep the product consistent:

- **Violet means AI.** Anything the AI authored (messages, scores, reasoning, audit rows) uses the `ai` tone or `AIMarker` / `AINote`. Model disagreement and "needs review" use `warning`, never `ai`.
- **Scores are never colour alone.** Use `ScoreBar` / `ScoreRing`, which print the number and a band label (Strong, Good, Mixed, Weak).
- **Motion** uses opacity and transform only; `tokens.css` turns animation off under `prefers-reduced-motion`. Nothing above the fold waits on JavaScript to become visible.

## Components (`packages/ui/src`)

| Group | Components |
|---|---|
| Actions | `Button` (primary, secondary, outline, ghost, destructive, link; `loading`, `asChild`), `IconButton` (requires `aria-label`) |
| Forms | `Field` (label + hint + error, wired to the control through context), `Input`, `Textarea`, `Select`, `Checkbox`, `RadioGroup`, `Switch` |
| Display | `Card`, `Badge`, `StatusPill`, `Avatar`, `Kbd`, `Separator`, `Container`, `PageHeader`, `StatCard` |
| Data | `DataTable` (sortable, sticky header, skeleton rows, `rowLinks` with `data-row-link`), `Pagination` + `paginate()`, `Timeline` |
| Scores and AI | `ScoreBar`, `ScoreRing`, `scoreBand()`, `ModelComparison`, `DisagreementBadge`, `AIMarker`, `AINote` |
| Feedback | `Alert`, `toast` + `Toaster`, `Spinner`, `Skeleton`, `Progress`, `EmptyState` |
| Overlays | `Dialog`, `ConfirmDialog` (async confirm with spinner), `Sheet`, `Popover`, `Tooltip`, `DropdownMenu` |
| Navigation | `AppShell`, `Breadcrumbs`, `CommandPalette` (Cmd/Ctrl+K) + `CommandPaletteTrigger`, `Tabs` (panels), `FilterTabs` (list filters), `Stepper`, `LinkProvider` |
| Conversation | `ChatBubble`, `TypingIndicator`, `Composer` (Enter sends, Shift+Enter newline, IME-safe) |
| Theme | `ThemeProvider`, `useTheme`, `ThemeScript`, `ThemeToggle` |

Use `Tabs` only when each tab has a panel; use `FilterTabs` when the strip filters a list. The dashboard's
dev-only `/ui-kit` route shows every component and state in both themes.

## Dashboard conventions

- **Data loading:** `useResource(key, fetcher)` from `src/lib/use-resource.ts`. It never sets state synchronously inside an effect (the `react-hooks/set-state-in-effect` lint rule), exposes `error` and the HTTP `status`, and `refresh()` is awaitable after mutations.
- **Access:** `WorkspaceGate` sends signed-out users to `/sign-in` and users without an organization to `/onboarding`. A 403 renders `Forbidden` naming the missing capability.
- **Links:** internal navigation uses `next/link`; shared navigation renders it through `LinkProvider`.
- **Environment:** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_CANDIDATE_PORTAL_URL` (dashboard), `NEXT_PUBLIC_DASHBOARD_URL` (marketing).

## Quality bar (last measured 2026-11-30)

| Check | Result |
|---|---|
| Lighthouse accessibility | 100 on marketing (desktop and mobile), sign-in, dashboard, jobs, job detail, pipeline builder, applications, application review, audit, team, candidate interview (mobile) |
| LCP, production builds, 4x CPU | Marketing 462 ms (mobile, Fast 4G) · dashboard 1,210 ms (desktop) · candidate interview 1,718 ms (mobile, Fast 4G); CLS 0 on all |
| Phone (390 px) | Every dashboard screen fits with no sideways scrolling; tables keep name and status on screen; permission matrix is a list. Desktop-first, but it must look good on a phone |
| Keyboard | Skip link first, visible focus ring, Cmd/Ctrl+K palette, dialogs trap focus and return it on Escape |
| Docker | `hr-dashboard` and `candidate-portal` images build and serve the redesigned apps |
| Lint | `pnpm --filter hr-dashboard lint`, `candidate-portal`, `marketing`, `@repo/ui`: 0 problems |
| API contract | `python3 infra/postman/run_collection.py`: 56/56 |

Before/after screenshots are in [screenshots/](screenshots/). Known backend issues that affect the UI, and the workarounds in place, are in [bug-list.md](bug-list.md).
