# Rutinappen

A calm morning, afternoon and evening routine app for children, with an NPF-friendly design.
NPF is the Swedish umbrella term for neurodevelopmental conditions such as ADHD and autism. The
app shows only what matters right now, with a time-timer instead of ticking seconds. It runs
entirely in the browser as an installable PWA: no account, no server, and no data leaves the
phone.

The app's UI is Swedish only. This README is for developers: how to run, build and test the app,
and how it is put together.

> **Status:** the app is built and tested locally (criteria 1–134 of
> [specs/acceptance-criteria.md](specs/acceptance-criteria.md)). Publishing and deploy
> (criteria 135–138) remain.

## Contents

- [The app in one minute](#the-app-in-one-minute)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Building and previewing the production app](#building-and-previewing-the-production-app)
- [Architecture](#architecture)
- [Testing](#testing)
- [Quality gate and CI](#quality-gate-and-ci)
- [How we work](#how-we-work)
- [Privacy rules and commit hooks](#privacy-rules-and-commit-hooks)
- [Dependencies and supply chain](#dependencies-and-supply-chain)
- [Deployment](#deployment)
- [Working with Claude Code](#working-with-claude-code)
- [Troubleshooting](#troubleshooting)
- [Specs](#specs)
- [License](#license)

## The app in one minute

A person has three routines: **Morgon** (morning), **Eftermiddag** (afternoon) and **Kväll**
(evening). Each routine is an ordered list of steps (emoji, short text, minutes) and has one end
time per weekday.

- A routine is visible only while its **time window** is open (morning from 05:00, afternoon from
  13:00, evening from 19:00; details under [Key domain concepts](#key-domain-concepts)).
- The **Nu view** ("now" view) shows the routine that is open now: a header such as
  `Morgon · Iväg 07:30`, a timer disc that shrinks during the last 60 minutes, the **Nu card**
  with the first unchecked step and a big `Klart ✓` button, and the rest of the list. Steps can
  be ticked off in any order and unticked again.
- When everything is ticked off, a **celebration** replaces the timer. When the end time has
  passed and steps remain, a calm text (`Dags att gå 🎒`) replaces the timer. Nothing ever counts
  upwards.
- When no window is open, the **rest view** says `Ingen rutin just nu 🌿` and when the next
  routine starts.
- The gear button opens the **editing screen**: one tab per routine, with its steps and its end
  times. Every valid change is saved at once; there is no save button.

### Design principles that shape the code

These come from the product spec and explain many decisions you will see:

- **Simple before complete.** A child should be able to use and change the app alone.
- **One thing in focus.** Large touch targets, an emoji on every step, short texts.
- **No shame.** No red anywhere, and never the words "missat", "sen" or "försenad" (missed,
  late, delayed). A test checks the copy and another checks the colors.
- **Only what applies now.** In the morning the evening is invisible, and vice versa.
- **Time as orientation, not pressure.** Whole minutes only, no seconds, and the timer color
  never changes as time runs out.
- **No surveillance.** No statistics, history or parent view. Check-offs are deleted when the
  window closes.

### Swedish words you will meet in the code

| UI (Swedish)               | Meaning                                        | Where in the code                      |
| -------------------------- | ---------------------------------------------- | -------------------------------------- |
| Morgon, Eftermiddag, Kväll | Morning, afternoon, evening                    | `RoutineKind` in `src/domain/model.ts` |
| Nu-vyn, Nu-kortet          | The "now" view, the card with the current step | `src/ui/nu/NuView.tsx`, `NuCard.tsx`   |
| Vilovyn                    | Rest view (no routine open)                    | `src/ui/nu/RestView.tsx`               |
| Iväg, Klart, Släck         | "Leave", "done", "lights out": the end time    | `END_WORD` in `src/domain/copy.ts`     |
| Tider                      | The end times section of the editing screen    | `src/ui/edit/EndTimes.tsx`             |
| Välkommen                  | The welcome screen (name and picture)          | `src/ui/welcome/WelcomeScreen.tsx`     |
| Inställningar              | Settings: the last section of editing          | `src/ui/edit/Settings.tsx`             |
| Du, Byt person, Ny person  | "You", switch person, new person               | `src/ui/edit/Settings.tsx`             |
| Tema                       | Theme, stored per person                       | `Theme` in `src/domain/model.ts`       |
| Akvarell, Skog, Skymning   | Watercolor, forest, dusk: the three themes     | `src/styles/directions/`               |
| Förhandsvisning            | The developer preview panel                    | `src/ui/preview/`                      |
| Börja om                   | Start over (erase all stored data)             | `src/ui/preview/PreviewApp.tsx`        |
| Gå (🚶), Skjuts (🚗)       | Walking, getting a ride (morning transport)    | `src/domain/transport.ts`              |
| Standard                   | The weekday's default transport                | `src/ui/edit/EndTimes.tsx`             |
| Dagar                      | The weekdays a step is active                  | `src/ui/edit/StepRow.tsx`              |
| Ljud, pling                | Sound, chime                                   | `src/domain/chimes.ts`                 |

## Quick start

You need:

- **Node 24.** The version is in `.node-version`; any version manager that reads it works (for
  example fnm).
- **pnpm 10** through corepack. The exact version is pinned in `package.json`
  (`packageManager`), so corepack fetches the right one.
- **Chrome or Chromium** to look at the app.

```bash
corepack enable
pnpm install    # also points git at .githooks (the "prepare" script)
pnpm dev        # http://localhost:5173
```

The app targets **Chrome on Android in portrait**. On a desktop, open Chrome DevTools, turn on
the device toolbar (Ctrl+Shift+M) and choose Pixel 7, or set 412×915 or 360×800. A desktop
layout is not a goal.

In `pnpm dev` the app has a **Förhandsvisning** (preview) button that opens a panel where you
can:

- move the app's clock to any weekday and time of the current week, or jump straight to
  Morgon, Eftermiddag, Kväll or Vila (rest), and return to the real time with `Följ riktig tid`;
- erase all stored data with `Börja om`.

The panel only exists for development and review. Production builds don't contain it (see
[Preview panel](#the-preview-panel-development-scaffolding)).

Two more one-time steps:

- **Before your first commit**, create `blocklist.local.txt` in the repo root. The commit hooks
  refuse to run without it. See [Privacy rules and commit hooks](#privacy-rules-and-commit-hooks).
- **Before your first end-to-end run**, install Playwright's browser:
  `pnpm exec playwright install --with-deps chromium`.

## Commands

All commands run from the repo root.

| Command           | What it does                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`        | Vite dev server with hot reload on http://localhost:5173, preview panel included. Does **not** enforce the production CSP.           |
| `pnpm build`      | Type check (`tsc -b`), then a production build into `dist/`.                                                                         |
| `pnpm preview`    | Serves `dist/` on http://localhost:4173 with the production security headers from `deploy/headers`.                                  |
| `pnpm test`       | All unit and component tests once (Vitest, jsdom).                                                                                   |
| `pnpm test:watch` | Vitest in watch mode: reruns affected tests on save.                                                                                 |
| `pnpm typecheck`  | TypeScript in strict mode, no output files.                                                                                          |
| `pnpm lint`       | ESLint, including the security and architecture rules.                                                                               |
| `pnpm format`     | Prettier writes all files. `pnpm format:check` only checks.                                                                          |
| `pnpm e2e`        | Builds the app twice (with and without the preview panel), serves both with the production headers and runs Playwright against them. |
| `pnpm check`      | The full local gate: typecheck, lint with zero warnings, format check, tests with coverage. CI runs this first.                      |

Running a subset:

```bash
pnpm test src/domain/windows.test.ts   # one test file
pnpm test -t "evening"                 # tests whose name contains "evening"
pnpm test --coverage                   # coverage report in coverage/index.html
pnpm e2e e2e/smoke.spec.ts             # build, then one e2e file
```

## Building and previewing the production app

`pnpm build` produces a folder of static files in `dist/`: `index.html`, hashed JavaScript, CSS
and font files under `assets/`, the service worker `sw.js` and `manifest.webmanifest`. That
folder is the whole app. There is no server code.

`pnpm preview` serves `dist/` with every header of `deploy/headers`, including the strict
Content Security Policy. (GitHub Pages, the planned host, sends no custom headers and serves
under `/<repo>/`: the build also carries the policy as a `<meta>` tag, the deploy build sets
`VITE_BASE=/<repo>/`, and `pnpm e2e` tests a build served that way as well.) Use it whenever you need
to know that something works under the CSP, because `pnpm dev` doesn't enforce it.

To get the preview panel in a built app, build with the flag into a separate folder, as the e2e
suite does:

```bash
VITE_PREVIEW_PANEL=1 pnpm exec vite build --outDir dist-preview
pnpm exec vite preview --outDir dist-preview --port 4173
```

Only `dist/` is ever deployed; `dist-preview/` is for testing and review.

The built app registers a service worker that caches everything for offline use. After a
rebuild, the new version takes over on the next load, but you may need one extra reload to see
it. If the page looks stale, use DevTools → Application → Service workers → Unregister, or a
fresh incognito window.

## Architecture

### The big picture

There is no backend and no API. The browser downloads the static files once, the service worker
caches them, and all user data lives in `localStorage` on the phone. What the screen shows is a
function of two things only: **the stored data and the current time**.

That makes time the hardest part of the app: windows that cross midnight, daylight saving time,
two routines whose windows overlap. The architecture exists to make that logic easy to test.

### Layers

```text
 src/main.tsx            composition root: creates the real adapters, registers the
     │                   service worker, renders <App> (or <PreviewApp> in dev)
     ▼
 src/ui/                 React views. They render values computed by the domain and
     │                   call store actions. No time logic.
     │
     │   src/ui/app-store.ts   loads and saves state through the storage port
     │
     ├──────────► src/domain/   pure functions: time windows, what the screen shows,
     │                          editing and validation, zod schemas. No React, DOM,
     │                          storage or system clock.
     │
     └──────────► src/ports/    small interfaces to the outside world (Clock, StoragePort),
                                each with one real adapter, plus fakes for tests
```

These rules are enforced by tooling, not only by convention:

- **`src/domain/` is pure.** ESLint rejects React and UI imports, `window`, `document`,
  `localStorage`, `new Date()` without arguments and `Date.now()` there. The current moment is
  always passed in as an argument.
- **Only `src/ports/storage*` may touch `localStorage` or `sessionStorage`.** ESLint and a Claude
  Code hook block it everywhere else.
- **Views contain no time logic.** They receive a computed `ScreenState` and render it.

Why ports? A port is a tiny interface (`Clock` is literally `{ now(): Date }`). The app gets the
real implementation, the tests get a fake. That's how a test can say "it is Monday 07:00" or "the
disk is full" in one line, or check that a chime was played without making a sound.

### Directory map

```text
src/
  main.tsx               entry point (see Layers)
  catalog.ts             step suggestions and the default routines
  trusted-types.ts       Trusted Types policy: only /sw.js may be loaded as a script URL
  domain/
    model.ts             types, limits and zod schemas for everything stored
    windows.ts           time windows and the active occurrence
    screen.ts            screenState(): what the screen shows at a given moment
    timer.ts             remaining minutes, disc fraction, "23 min kvar"
    session.ts           check-offs per occurrence, stale-session detection
    today.ts             today's steps: the ones active on the weekday
    transport.ts         the morning's end time and transport (walk or ride)
    plan.ts              planned starts counted back from the end time, the Nu card's time
    chimes.ts            decideChime(): which chime to play at a given moment
    rest.ts              greeting and "Nästa: Kväll 19:00" for the rest view
    edit.ts              field validation and immutable edits of PersonData
    defaults.ts          default PersonData copied from the catalog
    time.ts              DST-safe date helpers (weekday, start of day, add days)
    copy.ts              Swedish texts shared by the domain and the views
    zod-config.ts        puts zod in jitless mode (see Data and storage)
  ports/
    clock.ts             Clock, the system clock, an offset clock for the preview panel
    storage.ts           StoragePort and the localStorage adapter
    storage-fake.ts      in-memory Web Storage for tests
    sound.ts             SoundPort and the Web Audio adapter (two generated chimes)
    wake-lock.ts         WakeLockPort and the Screen Wake Lock adapter
  ui/
    App.tsx              picks the view: welcome, Nu view, rest view or editing screen
    app-store.ts         people, current person's data and session over the storage port
    use-theme.ts         puts the current person's theme on <html>
    use-minute-tick.ts   re-renders at each minute and when the tab becomes visible
    use-chimes.ts        evaluates the chime decision; unlocks audio on the first press
    use-wake-lock.ts     holds the screen wake lock while steps remain
    ErrorBoundary.tsx    calm "Något gick snett" with a reload button
    StorageNotice.tsx    one-time notice when storage can't be written
    welcome/             welcome screen (name and picture), also used for a new person
    people/              avatar and avatar picker
    nu/                  Nu view, person row, header, timer disc, Nu card, step list, rest view
    edit/                editing screen, step rows, end times, settings, draft-field hook
    preview/             preview panel (development scaffolding)
    primitives/          shadcn/ui components (currently button.tsx)
  styles/
    app.css              stylesheet entry point
    tokens.css           design tokens: the only place for visual constants
    directions/          token values for akvarell, skog and skymning
    fonts.css, motion.css
  assets/fonts/          self-hosted woff2 fonts with their licenses
  test/                  builders and render helpers for tests
e2e/                     Playwright tests against the built app
deploy/headers           production security headers (the source of truth)
specs/                   product spec, acceptance criteria, development setup
public/                  icons and favicons, copied as-is into the build
```

### How the screen is decided

Follow one render from start to finish:

1. `main.tsx` creates the real adapters, `systemClock` and `createBrowserStorage(...)`, and
   renders `<App>`.
2. `createAppStore` (in `src/ui/app-store.ts`) reads settings, people, the person's routines and
   the current session **synchronously** before the first render, so there is no loading state.
   Without a current person it stores nothing and `App` shows the welcome screen, which
   creates the first person with a copy of the default routines.
3. On every render `App` calls `clock.now()` and asks the domain for
   `screenState(data, session, now, name)`.
4. `screenState` returns a discriminated union: `rest`, `active`, `timeUp` or `allDone`, with
   everything the view needs (header text, steps with their checked state, the current step,
   the remaining time). The views switch on `view` and render.
5. `useMinuteTick` re-renders at every minute boundary and on `visibilitychange`, so a phone that
   wakes up shows the right routine at once. User actions call store methods (`toggleStep`,
   `updateData`), which update the state and write through the storage port.
6. When the stored session belongs to a window that has closed, the app removes it. No history
   is kept.

### Key domain concepts

An **occurrence** is one routine on one day. It exists only when the routine has an end time
for that weekday **and** at least one step. Its **window** is half-open, `[start, close)`:

| Routine   | Window opens | Window closes                      |
| --------- | ------------ | ---------------------------------- |
| Morning   | 05:00        | end time + 60 min                  |
| Afternoon | 13:00        | 19:00, whatever the end time       |
| Evening   | 19:00        | end time + 60 min (may pass 00:00) |

- The 60-minute **overhang** (`OVERHANG_MIN` in `windows.ts`) lets a routine stay a while after
  its end time.
- When two windows are open at the same moment, the one that **started later** wins.
- An evening window that passes midnight **belongs to the day it started**. Monday's evening is
  still Monday's at 00:15 on Tuesday.
- The **session key** `YYYY-MM-DD:kind` (for example `2026-11-23:evening`) identifies an
  occurrence. Check-offs are stored per session key and dropped when the window closes.
- **Remaining minutes** are `ceil((end − now) / 60 000)`. Above 60 minutes the disc is full and
  the text says `2 tim 20 min kvar`; at 60 and below the disc shrinks and the text says
  `23 min kvar`.
- Allowed end times are limited per routine (`END_TIME_RANGE` in `model.ts`), so that the windows
  never collide in surprising ways.

### Data and storage

The types in `src/domain/model.ts` follow the product spec's data model. Everything the app
stores starts with `rutin:`:

| Key                        | Content                                                       |
| -------------------------- | ------------------------------------------------------------- |
| `rutin:v1:settings`        | `Settings`: current person, sound on/off                      |
| `rutin:v1:people`          | `Person[]`: name, avatar id and theme of each person (max 10) |
| `rutin:v1:person:<id>`     | `PersonData`: one person's three routines                     |
| `rutin:v1:session:<id>`    | `Session`: check-offs of the occurrence that is open now      |
| `rutin:backup:<timestamp>` | Raw copy of a value that could not be read                    |
| `rutin:preview`            | Preview panel state (the clock offset). Development only.     |

The rules, all implemented in `src/ports/storage.ts`:

- **Stored data is untrusted.** Every read is parsed with a zod schema. Someone may have edited
  it by hand, or an older version of the app may have written it.
- **Unreadable data is never silently replaced.** The raw value is copied to
  `rutin:backup:<timestamp>` first, and then the defaults are used.
- **The port never throws.** When the browser refuses a write (quota exceeded, private mode,
  storage disabled), the value is kept in memory for the session and the app shows a one-time
  notice.
- **The catalog is copied, never referenced.** `src/catalog.ts` can change in any deploy without
  touching anybody's stored routines.

zod normally compiles fast parsers with `new Function`, which the CSP forbids. That's why
`src/domain/zod-config.ts` turns on jitless mode, and every module that defines a schema imports
it first.

The stored schema is versioned and migrated at start (settings and people at version 1, a
person's routines at version 2). A value that cannot be read is backed up under
`rutin:backup:<timestamp>` and never silently replaced. Nothing is stored before the first
person presses "Börja". To look at the data, open DevTools → Application → Local
storage. To start over, use `Börja om` in the preview panel or delete the `rutin:` keys.

### Styling and themes

- **Tailwind CSS v4**, configured in CSS; there is no `tailwind.config`. `src/styles/tokens.css`
  is the only place where colors, radii, spacing and type sizes are defined. Components use the
  utilities generated from the tokens (`bg-primary`, `min-h-touch`, `size-disc`, `p-card`),
  never raw color values.
- **Three themes**, chosen per person under Inställningar → Tema (the folder and the
  attribute call them directions). Each file in
  `src/styles/directions/` sets the token values under `[data-direction="..."]`, which
  `src/ui/use-theme.ts` puts on `<html>` before the first paint, together with the browser's
  `theme-color`. Components contain no theme-specific code. The default, and the welcome
  screen's theme, is `akvarell`.
- **Fonts are self-hosted** woff2 files in `src/assets/fonts/<family>/`, each with its SIL Open
  Font License text. No request ever leaves the origin.
- **Motion** lives in `src/styles/motion.css`: a short confetti burst when the last step is
  checked, and nothing under `prefers-reduced-motion`.
- **shadcn/ui** (Radix) components go into `src/ui/primitives/` (see `components.json`). Some
  Radix overlays inject `<style>` tags at runtime, which the strict CSP blocks, so check every new
  component in the e2e suite.
- **Hard rules:** no red (a unit test parses every theme's colors and rejects hues near red
  in OKLCH), no dark mode in v1, text contrast at least 4.5:1, touch targets at least 48×48 px.

### PWA and offline

`vite-plugin-pwa` (configured in `vite.config.ts`) generates the manifest and a Workbox service
worker that precaches every built file. The app works offline after the first visit.

- The service worker is registered from `main.tsx` through `virtual:pwa-register`, not with an
  inline script, so the CSP can stay strict.
- `registerType: 'autoUpdate'` with `skipWaiting` and `clientsClaim`: a new deploy activates
  without the user doing anything.
- The manifest colors must stay in sync with the default theme's `--background` (the
  manifest needs hex values).

### The preview panel (development scaffolding)

`main.tsx` loads the panel only when `import.meta.env.DEV` is true or the build was made with
`VITE_PREVIEW_PANEL=1`. Both conditions are known at build time, so the bundler removes the
panel's code from a normal production build entirely. An e2e test checks this.

The panel wraps the clock in an **offset clock** (`offsetClock` in `src/ports/clock.ts`): the
real time plus a stored offset. The rest of the app doesn't know it is being time-travelled,
which is the point of the Clock port. The panel stays as development and e2e scaffolding.

### Security model

A client-only app still has an attack surface: everything it renders and everything it reads
from storage. The baseline follows the OWASP Top 10:

- **Content Security Policy.** `deploy/headers` is the single source of truth for the production
  headers. `vite.config.ts` parses that file and `vite preview` sends it, so the e2e suite tests
  the real policy. Only same-origin resources are allowed, with no inline scripts or styles and
  no third-party anything.
- **Trusted Types** are enforced (Chromium). `src/trusted-types.ts` installs a default policy
  that only lets the service worker URL through. The e2e suite fails on any CSP or Trusted Types
  violation.
- **No HTML sinks.** User text is rendered as React text only. ESLint (and a Claude Code hook)
  reject `dangerouslySetInnerHTML`, `innerHTML`, `eval` and `new Function`.
- **Untrusted input is parsed.** Everything from storage (and later from imported files) goes
  through zod, and the schemas cap all lengths.
- **No stray logging.** `console.log` is a lint error; `console.warn` and `console.error` are
  for real failures only.

## Testing

### Approach

Development is test-driven: write a failing test for a behavior, write the least code that
makes it pass, then refactor. Each test covers one behavior and is named after it. Tests
describe what a user sees: UI tests query by role and text, never by CSS class or test id.

| Layer  | Where                           | Tool                                       | What it proves                                                                                     |
| ------ | ------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Domain | `src/domain/*.test.ts`          | Vitest                                     | Windows, screen states, timer texts, validation, defaults. Plain functions in, values out.         |
| Ports  | `src/ports/*.test.ts`           | Vitest + an in-memory Web Storage          | Round trip, corrupt JSON, schema failure with backup, write failure, offset clock.                 |
| Styles | `src/styles/directions.test.ts` | Vitest, reading the CSS as text            | No color token in any direction is red.                                                            |
| UI     | `src/ui/**/*.test.tsx`          | Testing Library + user-event + fake timers | Views, focus, check-off, editing, reload behavior, preview panel.                                  |
| E2E    | `e2e/*.spec.ts`                 | Playwright, Pixel 7 profile, the built app | Whole flows, axe accessibility scans, 48 px targets, no CSP reports, offline, no foreign requests. |

### Test helpers

- **Builders** in `src/test/builders.ts` keep test data short and readable:
  `aPersonData().withEndTime('morning', 'mon', '07:30').build()`, `aStep().withMinutes(5)`,
  `steps(3)`, `aSession(key, checked)`.
- **A fixed test week.** `at('mon', '07:00')` is Monday 2026-11-23 at 07:00; the week runs to
  Sunday 2026-11-29. `sessionKey('mon', 'morning')` gives the matching session key.
- **Rendering the whole app** with `startApp({ now, data, session })` from
  `src/test/render-app.tsx`. It turns on fake timers, sets the system time, seeds an in-memory
  storage and returns `{ storage, user, reload }`. `reload()` remounts the app over the same
  storage, like a page reload. `advance(ms)` moves time forward and `becomeVisibleAt(moment)`
  simulates a phone waking up.
- **Storage fakes** in `src/ports/storage-fake.ts`: `createMemoryStorage()` is the real adapter
  over an in-memory Web Storage, and `storage.web.failWrites(true)` simulates a full disk.
- **Time zone.** Tests run in `Europe/Berlin` (set in `vite.config.ts`), a zone with daylight
  saving time, so the DST cases are real.

A domain test reads like the spec:

```ts
const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()

it('shows the morning routine until 60 minutes after its end time', () => {
  expect(activeOccurrence(data, at('mon', '08:29'))?.kind).toBe('morning')
  expect(activeOccurrence(data, at('mon', '08:30'))).toBeNull()
})
```

A UI test renders the app at a given moment and acts like a user:

```ts
afterEach(restoreEnvironment)

it('checks the current step with "Klart ✓"', async () => {
  const { user } = startApp({
    now: at('mon', '07:00'),
    data: aPersonData().withEndTime('morning', 'mon', '07:30').build(),
  })
  await user.click(screen.getByRole('button', { name: /Klart/ }))
  expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
})
```

### End-to-end tests

`pnpm e2e` makes two builds and serves each with `vite preview` and the production headers:

- `dist-preview/` (with the preview panel) on port 4173, for the flows that need to move the
  clock;
- `dist/` (the real production build) on port 4174, for `e2e/no-preview.spec.ts`, which checks
  that the panel isn't there.

On failure, traces and screenshots end up in `test-results/`. Open a trace with
`pnpm exec playwright show-trace <path-to-trace.zip>`. Locally, Playwright reuses a server that
is already running on these ports; see [Troubleshooting](#troubleshooting).

### Coverage

`pnpm check` runs the tests with coverage. `src/domain/` must reach 95 % statements, functions
and lines and 90 % branches, or the run fails. UI code has no hard target. The HTML report is
written to `coverage/index.html`.

## Quality gate and CI

`pnpm check` must be green before every commit. It runs, in order: `pnpm typecheck`,
`pnpm lint --max-warnings=0`, `pnpm format:check` and `pnpm test --coverage`.

TypeScript is stricter than the default: besides `strict`, it has `noUncheckedIndexedAccess`
(an array element may be `undefined`) and `exactOptionalPropertyTypes` (an optional property is
not the same as one set to `undefined`).

CI (`.github/workflows/ci.yml`) runs on every push and pull request:

1. `pnpm install --frozen-lockfile`
2. `pnpm check`
3. `pnpm audit --prod --audit-level=high`
4. Install Playwright Chromium, then `pnpm e2e`
5. On failure, upload the Playwright report

GitHub Actions are pinned to commit SHAs, not tags, so a compromised tag can't change what runs.

## How we work

- **Spec first.** A feature starts as a spec in `specs/` with numbered acceptance criteria, which
  are folded into `specs/acceptance-criteria.md` when it is built. Tests and code refer to
  those numbers, for example `describe('header (25)', ...)`.
- **Tests first,** committed failing before the implementation. A test is never weakened or
  deleted to make it pass.
- **Show evidence.** "It works" means the command you ran and the tail of its output.
- **Look at the UI** before calling it done: screenshots at 360×800 and 412×915.
- **Language.** The UI is Swedish. Code, comments, test names and commit messages are English.
- **Copy** is short, calm and shame-free (see the
  [design principles](#design-principles-that-shape-the-code)).
- **Formatting** is Prettier's job: no semicolons, single quotes, 100 characters per line, and
  Tailwind classes sorted by `prettier-plugin-tailwindcss`.
- **Imports** use the `@/` alias for `src/`, for example `import { KEYS } from '@/ports/storage'`.

## Privacy rules and commit hooks

The repo and the app are public, so nothing in them may identify a real person: **no real
names, places, schools or schedules** in code, tests, screenshots or commit messages. Test data
uses invented names such as "Alex" and "Sam". Personal routines are entered in the app on the
phone and never committed.

Two git hooks enforce this. `pnpm install` activates them by setting `core.hooksPath` to
`.githooks`.

- **pre-commit** checks the commit identity, the staged file paths and every added line against
  a local blocklist.
- **commit-msg** checks the commit message against the same list.

The blocklist is `blocklist.local.txt` in the repo root: one term per line, `#` starts a
comment, matching is case-insensitive. It is gitignored and must never be committed or shared.
Set `ROUTINE_BLOCKLIST` to keep it somewhere else. The hooks don't print the term that matched.

Good to know:

- Binary files, such as screenshots, are **not** scanned. Check them yourself.
- Commits use an anonymous no-reply identity, never a personal name or e-mail address.
- Never bypass the hooks with `--no-verify`.

## Dependencies and supply chain

`pnpm-workspace.yaml` hardens installs:

- `minimumReleaseAge: 10080`: only versions that have been public for at least 7 days are
  installed. A brand-new release simply doesn't resolve yet.
- `onlyBuiltDependencies: []`: no dependency may run install scripts.
- `trustPolicy: no-downgrade`: a version published with weaker provenance than earlier versions
  is rejected. Each exception is listed with a reason.
- `blockExoticSubdeps: true`: no transitive dependency from a git repo or a raw tarball URL.

Before adding or removing a dependency, discuss it first. The default answer is "no new
dependency". TypeScript is pinned to 6.0.x, because typescript-eslint doesn't support
TypeScript 7 yet. At runtime the app loads nothing from third parties: no CDN, no web fonts from
other origins, no analytics.

## Deployment

Deployment is **not configured yet**, on purpose: everything that can be tested locally is
finished first, and publishing and deploying comes last (criteria 135–138 of
[specs/acceptance-criteria.md](specs/acceptance-criteria.md)). The plan:

- Host: GitHub Pages, served from `https://<account>.github.io/<repo>/`.
- Deploy only from a green `main`, through a CI job that `needs: check`.
- Pages cannot send custom headers. The build renders the CSP of `deploy/headers` into a
  `<meta>` tag instead; `frame-ancestors`, Permissions-Policy, COOP/CORP, `nosniff` and the
  per-path cache rules are not sent. `deploy/headers` stays the
  source of truth, and `pnpm preview` still serves all of it.

## Working with Claude Code

The repo is set up for development with Claude Code:

- `CLAUDE.md` holds the project instructions.
- `.claude/rules/` holds rules for domain, React and security code.
- `.claude/skills/` holds workflows such as `/spec`, `/feature`, `tdd` and `verify`.
- `.claude/agents/` holds reviewers for code, security and UI, and a test writer.
- `.claude/hooks/` holds guard rails: for example, they block HTML sinks and direct
  `localStorage` access, and they ask before changing `deploy/headers` or other guard rails.
- `.mcp.json` configures a Playwright browser for screenshots of the running app.

A new feature runs as `/spec`, then a fresh session with `/feature specs/<slug>.md`.

## Troubleshooting

| Symptom                                                               | Cause and fix                                                                                                                                                             |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Works in `pnpm dev` but breaks in `pnpm preview` or `pnpm e2e`.       | The dev server doesn't enforce the CSP. Look for CSP errors in the console; a common cause is a component that injects a `<style>` tag.                                   |
| E2E fails because the "Förhandsvisning" button is missing.            | Locally Playwright reuses whatever already runs on port 4173. If `pnpm preview` (the build without the panel) is running there, stop it and run `pnpm e2e` again.         |
| `pnpm install` or `pnpm add` can't find a version that exists on npm. | `minimumReleaseAge`: the version is younger than 7 days. Pick an older version or wait.                                                                                   |
| The built app shows an old version.                                   | The service worker serves the cached build. Reload once more, or unregister the service worker in DevTools → Application.                                                 |
| `git commit` fails with "blocklist missing" or "blocklist is empty".  | Create `blocklist.local.txt` in the repo root with at least one term.                                                                                                     |
| The app shows "Det går inte att spara just nu".                       | The browser refused to write to `localStorage` (full, or blocked in this mode). The app keeps working in memory until it is closed.                                       |
| A UI test hangs on `user.click()`.                                    | With fake timers, user-event needs `advanceTimers`. Use `startApp(...)`, which sets that up, rather than calling `userEvent.setup()` yourself.                            |
| Tests disagree about times near midnight or in March and October.     | Domain functions must take `now` as an argument and use the helpers in `src/domain/time.ts`, which handle daylight saving time. Never use the system clock in the domain. |

## Specs

- [specs/routinehelper-spec-1.md](specs/routinehelper-spec-1.md): the product spec (Swedish):
  principles, screens, data model and default routines, as built.
- [specs/acceptance-criteria.md](specs/acceptance-criteria.md): the numbered, testable criteria
  that tests and code refer to. 1–134 are built; 135–138 (publish and deploy) are not.
- [specs/claude-setup-instructions.md](specs/claude-setup-instructions.md): the development
  setup with Claude Code: permissions, hooks, skills, reviewers and the security controls.

## License

[MIT](LICENSE). Copyright (c) 2026 Rutinappen contributors.
