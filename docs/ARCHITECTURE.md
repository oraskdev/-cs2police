# CS2Police architecture & contributor conventions

## Architecture diagram

![Architecture](architecture.svg)

One Next.js web service on Render talks to one private PostgreSQL database and to a fixed set of external
providers. The Google tag and Microsoft Clarity are loaded by the browser on public pages only.

Stack: Next.js 16 (App Router, React 19, TypeScript strict), Tailwind CSS v4 (tokens in `src/app/globals.css`),
PostgreSQL + Prisma 6, Vitest (unit/integration), Playwright (E2E). One web service; the durable job worker
runs in-process (`WORKER_INPROCESS=1`) or standalone (`npm run worker`).

```
src/app/(site)/        public pages (Header/Footer layout). [slug]/ renders every tool from the registry
src/app/(account)/     signed-in pages (dashboard, cases, checkout) — always noindex
src/app/admin/         admin control center — always noindex, RBAC + TOTP
src/app/api/           route handlers (wrap with route() from src/lib/http.ts)
src/lib/               server libraries (db, env, session, rbac, steam/*, settings, audit, ratelimit, seo …)
src/components/        shared UI (ui.tsx server-safe, client-ui.tsx client helpers, ToolPage shell)
src/tools/             tool registry: types.ts, registry.ts, components.ts, groups/*.meta.ts + *.components.ts
src/tools/<group>/     tool implementations: <Name>.tsx (client UI) + <name>.logic.ts (pure, tested)
src/content/           editorial data (guides, commands, maps) as typed TS modules
worker/                job runner entrypoint
tests/unit|integration|e2e
```

## Hard product rules (apply to every page and tool)
- Never invent data. No fake counters, testimonials, ratings, pro settings, prices or patch details.
  If a data source is missing, the tool is `status: "unavailable"` (noindex, not in sitemap, not counted).
- Independent service: not affiliated with Valve/Steam/law enforcement. No Valve logos or game art; original SVG only.
- No cheats, no live competitive assistance, no automation of gameplay or reporting, no gambling.
- Never infer guilt. Heuristic outputs carry `heuristic: true` and are labelled uncertain.
- Formulas and reference numbers must be verifiable; cite a primary source in `sources`. If unsure, verify on the
  web before shipping; if it cannot be verified, leave it out and say so.

## Adding a tool
1. Pure logic in `src/tools/<group>/<name>.logic.ts` (no React, no DOM) with a Vitest file in `tests/unit/<group>/<name>.test.ts`.
2. Client UI in `src/tools/<group>/<Name>.tsx` — starts with `"use client"`, `export default function`.
3. Add a `ToolMeta` (see `src/tools/types.ts`) to `src/tools/groups/<group>.meta.ts` and a `dynamic(() => import(...))`
   entry keyed by slug in `src/tools/groups/<group>.components.ts`. See `groups/steam.*` and `src/tools/steam/SteamIdConverter.tsx`.
4. The page appears at `/<slug>` automatically with breadcrumbs, FAQ, JSON-LD, related tools and sitemap entry.

ToolMeta quality bar (SEO is release-blocking):
- `title` unique, 40–60 chars, no brand suffix (the layout appends “| CS2Police”). `description` unique, 120–160 chars.
- `h1` unique and different from other tools. `summary` is an answer-first paragraph (2–3 sentences).
- `howTo` 3–5 steps. `sections` ≥ 2 with original explanation: the formula/method, caveats, when to use it (≥ 250 words total).
- `examples` with real worked numbers where the tool is a calculator. `faq` 3–5 genuine questions.
- `sources` ≥ 1 primary source. `related` 3–5 slugs. `tests` lists the test file. `updated` = today (2026-12-06).
- Plain strings only (no markdown/HTML) in meta fields.

## UI conventions
- Use the classes in `globals.css`: `btn btn-primary|btn-ghost|btn-danger btn-sm`, `input`, `select`, `textarea`,
  `label`, `hint`, `panel`, `badge badge-blue|ok|warn|danger`, `table` inside `table-wrap`, `mono`, `eyebrow`, `prose-cs`.
- Helpers in `src/components/client-ui.tsx`: `Field`, `NumberField`, `ResultRow`, `CodeOut`, `CopyButton`, `track(name, tool)`.
  Call `track("tool_complete", "<slug>")` once when the user gets a result (debounced / on action, not on every keystroke).
- Colours via Tailwind theme tokens: `text-silver|mute|dim|blue|blue-2|danger|ok|warn`, `bg-ink|ink-2|panel`, `border-line|line-2`.
- Accessibility (WCAG 2.2 AA): every input has a `<label htmlFor>`; touch targets ≥ 44px (the `btn`/`input` classes do this);
  results in an `aria-live="polite"` region; errors use `role="alert"` + `text-danger`; never colour-only meaning;
  canvas/SVG visuals need `role="img"` + `aria-label`; honour `prefers-reduced-motion`; everything keyboard-operable.
- Must not overflow at 360px width: use `grid gap-4 sm:grid-cols-2`, `min-w-0`, `break-words`, `overflow-x-auto` for wide tables.
- Tools render inside a `.panel` provided by the shell: do not add another outer card or an `<h1>`; use `<h2>/<h3>` sparingly.
- No external network calls from the browser except our own `/api/*`. No third-party scripts, fonts or images.
- Persist user preferences only in `localStorage` under keys prefixed `cs2p:`; never cookies.

## Server conventions
- Route handlers: `export const POST = route(async (req, params) => { … })` — adds same-origin CSRF check and error mapping.
  Validate with zod via `body(req, schema)`. Auth: `requireUser()`; staff: `requirePermission("perm")` (RBAC + TOTP + re-auth).
- Every admin mutation writes `audit({ actorId, actorRole, action, subjectType, subjectId, before, after, reason })`.
- Settings/flags: `getSetting(key)` / `flag("flag.x")` from `src/lib/settings.ts`.
- Outbound HTTP only to fixed provider hosts through `providerFetch()` (timeout, retry/backoff, circuit breaker, quota count).
  Never fetch a user-supplied URL.
- Private pages export `metadata = PRIVATE_META` (noindex) from `src/lib/seo.ts`; public pages use `pageMeta({...})`.

## Commands
`npm run typecheck` · `npm run lint` · `npm test` · `npm run test:e2e` · `npm run build` · `npm run seo:crawl`

## Admin control center conventions (`/admin`, `/api/admin/*`)
- Pages are server components under `src/app/admin/<module>/page.tsx`. First line of every page:
  `const { user } = await adminPage("<permission>")` from `src/lib/admin.ts` (anonymous → sign-in, non-staff → 404,
  no verified TOTP → /admin/mfa, missing permission → 404). Permissions live in `src/lib/rbac.ts` — never invent new checks in UI only.
- APIs under `src/app/api/admin/<module>/…/route.ts` use `adminRoute("<permission>", async ({ auth, params, req, log }) => …)`.
  It enforces CSRF (same-origin), RBAC, TOTP-verified session and — for permissions listed in `SENSITIVE` — a fresh re-auth.
  Every mutation calls `await log({ action, subjectType, subjectId, before, after, reason })`. Use `requireReason()` where a reason is mandatory.
- Lists: filters live in the URL (GET `FilterBar`), server-side pagination via `listParams()` + `Pager`, so KPI cards can deep-link to
  filtered tables. Every KPI uses `<Kpi href=…>` and links to the underlying records. `null` means unavailable — never render it as 0.
- Mutations from the UI use `<ActionButton url method payload confirm reason fields tone />` (confirm panel → reason → TOTP re-auth
  prompt when the API answers `reauth_required` → refresh). A control that cannot work yet must be rendered `disabled` with `disabledReason`.
- Shared pieces: `src/components/admin/ui.tsx` (PageHead, Kpi, Pager, Empty, Card, FilterBar, F, fmtDT, fmtD, usd, JsonDiff),
  `ActionButton.tsx`, `adminFetch.tsx` (`useAdminApi`). CSV exports: `toCsv()` + `csvResponse()` from `src/lib/http.ts`
  (formula-injection safe); exports redact sensitive values (never emails in full unless the permission is `users.export`, never secrets, never evidence text).
- Privacy: never display or export secrets, TOTP data, raw IPs (only `ipHash`), or decrypted evidence unless the page is the
  case-moderation view and the access itself is audited (`case.view`). No impersonation. No bulk actions targeting Steam accounts.
- Object-level checks on every endpoint (load by id, verify it exists, verify actor may act on that subject: e.g. nobody edits
  a user with an equal or higher role except an OWNER; the last OWNER can never be demoted, suspended or deleted).
- All admin pages inherit noindex from the layout; do not add them to navigation outside `/admin`.
