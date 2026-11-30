# Rutinappen (routinehelper): client-only React SPA (PWA, localStorage)

A calm morning/afternoon/evening routine app for children, NPF-friendly. Product spec:
specs/routinehelper-spec-1.md; numbered criteria: specs/acceptance-criteria.md. TypeScript (strict) + React 19 + Vite 8 + Tailwind v4 + shadcn/ui
(Radix). No backend: all state lives in localStorage on the phone; the app ships as static files
plus a service worker. Target: Chrome on Android, portrait. UI text is Swedish only; code,
comments, test names and commit messages are English.

## Commands (pnpm, repo root)

- Dev: `pnpm dev` · Tests: `pnpm test` (one file: `pnpm test src/domain/windows.test.ts`)
- `pnpm typecheck` · `pnpm lint` · `pnpm format` · E2E on the built app: `pnpm e2e` (builds first)
- Full gate (CI runs this, then audit and e2e): `pnpm check`
- Update all dependencies + pnpm to the newest set that passes check/audit/e2e, then propose a
  commit (needs a clean tree): `pnpm deps:update`

## Workflow

- Non-trivial work: plan first, tests first (tdd skill). Commit failing tests before
  implementing; never weaken or delete a test to make it pass.
- "It works" = paste the command and the tail of its output.
- UI isn't done until you've looked at it: Playwright MCP screenshots at 360×800 and 412×915.
- New feature: /spec → new session → /feature specs/<slug>.md. Before every commit: verify skill.

## Architecture (spec: "Utveckling och test")

- src/domain/: pure functions (time windows, end times, backward plan, Nu step, chime decisions,
  migrations, catalog → default routines). No React, DOM or system clock; ESLint enforces it.
- src/ports/: Clock, Storage, Sound, WakeLock interfaces + real adapters; tests use fakes.
- src/ui/: views and components; src/ui/primitives/: shadcn. src/catalog.ts: step catalog.

## Decisions not visible in code

- All persistence goes through the storage port (src/ports/storage\*): versioned keys
  `rutin:v1:*`, zod-validated reads, migrations, quota handling. Nothing else touches
  localStorage (guard hook + ESLint).
- Data from storage, imported files or URL params is UNTRUSTED: parse with zod. Unreadable data
  is copied to `rutin:backup:<timestamp>` first, never silently replaced.
- No dangerouslySetInnerHTML, eval, new Function, innerHTML. A hook and ESLint enforce this.
- Styling: Tailwind utilities + tokens in src/styles/tokens.css. No raw colors, no red, no dark
  mode in v1. Copy is shame-free: never "missat", "sen", "försenad".
- No third-party scripts, CDNs, fonts or analytics at runtime (strict CSP in deploy/headers).
- PRIVACY: the repo and app are public. No real names, places, schools or schedules anywhere
  (code, tests, screenshots, commit messages). Test data uses invented names ("Alex", "Sam").
  .githooks/pre-commit checks staged changes and the commit identity against
  blocklist.local.txt (local only: never print, copy or commit its contents). Never use
  `--no-verify`.

## Gotchas

- Published: origin is GitHub (public, single initial commit). Pushing to `main` runs CI only;
  a release is `main` merged into `prod` and pushed, which deploys to Pages (criterion 136).
  Pushes and releases need the user's go-ahead.
- Host will be GitHub Pages (`/<repo>/` subpath, no custom headers): the CSP also ships as a
  meta tag rendered from deploy/headers; headers without a meta form are a recorded deviation.
- The prod CSP lives in deploy/headers. `pnpm dev` doesn't enforce it; `pnpm preview` and
  `pnpm e2e` do. Strict CSP blocks runtime-injected <style> tags (some Radix/shadcn overlays):
  check new components in e2e.
- Trusted Types is enforced; src/trusted-types.ts allows only the sw.js URL. Keep e2e violation-free.
- PWA is registerType 'autoUpdate' (spec) + skipWaiting/clientsClaim: deploys activate silently.
- pnpm `minimumReleaseAge` is 7 days, so brand-new versions don't resolve. Adding or removing
  dependencies needs the user's approval.
- TypeScript is pinned to 6.0.x: typescript-eslint doesn't support TS 7 yet.
- The Bash sandbox has its own network namespace: `pnpm dev`/`pnpm preview` run outside it so the
  Playwright MCP browser can reach them; `pnpm e2e` runs fully inside.

## Compact instructions

Preserve: current spec path, failing test names, files changed, open TODOs.
