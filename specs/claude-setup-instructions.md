# Rutinappen – development setup with Claude Code

How this repo is set up for agentic development: what is configured, where it lives and what
each part enforces. The app itself is described in
[routinehelper-spec-1.md](routinehelper-spec-1.md) and
[acceptance-criteria.md](acceptance-criteria.md). The files named here are the source of truth;
this page only says what they are for.

## The idea

Every rule that has to hold is enforced by a hook, a lint rule, a test or the CSP, not by
prose. Three things carry the setup:

1. **Tell Claude what it cannot see.** A short `CLAUDE.md` with the commands, the workflow and
   the decisions that are not visible in the code.
2. **Give it a check to run.** `pnpm check` and `pnpm e2e`, and screenshots for UI work. "It
   works" means the command and the tail of its output.
3. **Enforce what has no exceptions.** Deny rules, hooks and the sandbox hold in every
   permission mode.

## Stack

Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 + shadcn/ui (Radix), zod for everything
read from storage or files, vite-plugin-pwa, Vitest + Testing Library, Playwright with
`@axe-core/playwright`. Node comes from `.node-version`, pnpm from `packageManager` in
`package.json` (corepack). No backend.

## Commands

| Command              | What it does                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm dev`           | Dev server on port 5173, with the preview panel. Does not enforce the CSP.                     |
| `pnpm test`          | Unit and UI tests (Vitest). One file: `pnpm test src/domain/windows.test.ts`                   |
| `pnpm check`         | The full gate: typecheck, lint with zero warnings, format check, tests with coverage, script tests |
| `pnpm e2e`           | Builds three variants (production, with preview panel, under a subpath) and runs Playwright     |
| `pnpm preview`       | Serves the production build on port 4173 with the headers of `deploy/headers`                  |
| `pnpm check:privacy` | Checks the git history and the builds against the local blocklist                              |
| `pnpm deps:update`   | Updates all dependencies to the newest set that passes check, audit and e2e                    |

## What is where

```text
CLAUDE.md                 commands, workflow, decisions not visible in code, gotchas
.claude/settings.json     permissions (allow / ask / deny), hooks, sandbox
.claude/rules/            path-scoped rules: domain.md, react.md, security.md
.claude/hooks/            guard.sh, format.sh, stop-check.sh
.claude/skills/           spec, feature, tdd, verify, design-system, local-storage, pwa,
                          secure-frontend, release
.claude/agents/           code-reviewer, security-reviewer, ui-reviewer, test-writer
.mcp.json                 Playwright MCP server, limited to the local dev and preview ports
.githooks/                pre-commit and commit-msg privacy hooks
.github/workflows/ci.yml  check, audit and e2e on every push and pull request
deploy/headers            the production security headers (source of truth)
eslint.config.js          security, accessibility and architecture rules
pnpm-workspace.yaml       supply-chain settings
specs/                    this folder
```

## Permissions, hooks and sandbox

**Permissions** (`.claude/settings.json`):

- **Allow:** the test, typecheck, lint, format, build, check, e2e, dev and preview commands, and
  read-only git commands.
- **Ask:** adding, removing or updating dependencies, `pnpm dlx`, `npx`, `npm install` and
  `git push`. Every new dependency needs a yes from the developer.
- **Deny:** reading `.env` files, SSH keys and package-registry or GitHub credentials; force
  pushes; commits that skip hooks; piping downloads into a shell; publishing packages.

**Hooks** (`.claude/hooks/`):

| Hook            | When                  | What it does                                                                                           |
| --------------- | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `guard.sh`      | Before an edit        | Blocks edits to `.env` files, `pnpm-lock.yaml` and the blocklist. Forces a permission prompt for `deploy/headers`, the settings, the hooks, the workflow and `pnpm-workspace.yaml`. In `src/`: blocks HTML and code-execution sinks, and Web Storage outside `src/ports/storage*`. |
| `format.sh`     | After an edit         | Formats the edited file. Never blocks.                                                                 |
| `stop-check.sh` | Before Claude stops   | Does not let a turn end with type or lint errors. Gives up after three forced retries.                 |

**Sandbox:** shell commands run sandboxed, with network access to the package registry and
GitHub only. `pnpm dev` and `pnpm preview` are excluded so that a browser outside the sandbox
can reach them; `pnpm e2e` runs fully inside.

## Workflow

- A feature starts with `/spec`, which interviews and writes `specs/<slug>.md` with numbered
  acceptance criteria and threat notes, and writes no code.
- A fresh session then runs `/feature specs/<slug>.md`: plan, failing tests for every criterion
  (test-writer agent), a `test:` commit, implementation until green (tdd skill), screenshots at
  360×800 and 412×915 for UI changes, reviews, then the verify skill.
- Tests are committed before the implementation and are never weakened or deleted to make them
  pass.
- Reviews run in fresh subagents that have not seen the conversation: code-reviewer always,
  ui-reviewer when the UI changed, security-reviewer when storage, import/export, links,
  headers, dependencies or the Vite config changed.
- The verify skill runs before every commit: `pnpm check`, `pnpm e2e`, then a look at
  `git status` and the diff.
- When a feature is done, its criteria are folded into
  [acceptance-criteria.md](acceptance-criteria.md) and the product spec is brought up to date.

## Architecture rules that are enforced

- `src/domain/` is pure: no React, DOM, storage or system clock. ESLint blocks `new Date()` and
  `Date.now()` there; the moment is passed in from the Clock port.
- Only `src/ports/storage*` touches Web Storage (guard hook and ESLint).
- No `dangerouslySetInnerHTML`, `eval`, `new Function` or `innerHTML` (guard hook, ESLint
  including `eslint-plugin-no-unsanitized`, and Trusted Types in the CSP).
- Accessibility: `eslint-plugin-jsx-a11y`, role-based tests, and axe scans in the e2e suite.
- Styling uses Tailwind utilities and the tokens in `src/styles/`; no raw colors, no red, no
  dark mode. The design-system skill holds the details.

## Security: OWASP Top 10:2025 for a client-only SPA

With no server, the attack surface is XSS, misconfigured headers, the dependency tree and
untrusted data in the browser.

| OWASP 2025                         | What it means here                                                    | Control                                                                 | Enforced by                                   |
| ---------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------- |
| A01 Broken Access Control          | Anything in the bundle or localStorage is readable by the user        | No hidden features, admin flags or PINs presented as security           | Rules, security-reviewer                      |
| A02 Security Misconfiguration      | Missing or loose CSP and headers; debug code in production            | Strict CSP and headers, no inline scripts or styles, no preview panel in production | `deploy/headers`, guard hook, e2e   |
| A03 Software Supply Chain Failures | Malicious or compromised npm packages                                 | Few dependencies, committed lockfile, approval for every change, minimum release age, blocked install scripts, audit in CI, actions pinned to commit SHAs | Settings, `pnpm-workspace.yaml`, CI |
| A04 Cryptographic Failures         | Secrets in the client                                                 | No secrets client-side at all                                           | Rules, security-reviewer                      |
| A05 Injection                      | DOM XSS through HTML sinks, `javascript:` links, `eval`               | React text rendering only, Trusted Types enforced                       | Guard hook, ESLint, CSP                       |
| A06 Insecure Design                | Features that store more than needed, or trust imported files         | Threat notes and data minimization in every spec                        | spec skill                                    |
| A07 Authentication Failures        | Not applicable: there is no authentication                            | –                                                                       | –                                             |
| A08 Data Integrity Failures        | Tampered or corrupt localStorage or import data                       | zod on every read, versioned migrations, backups, size limit on imports | local-storage skill, tests                    |
| A09 Logging and Alerting Failures  | Personal data in console logs; silent failures                        | No telemetry; user-visible, calm error states                           | Rules, code review                            |
| A10 Exceptional Conditions         | Quota errors, private mode and parse errors crash the app             | Explicit handling, error boundary, fail safe                            | local-storage skill, tests                    |

- **Headers.** `deploy/headers` holds the CSP (`default-src 'self'`, no inline scripts or
  styles, Trusted Types enforced) and the other security headers. `pnpm preview`, and therefore
  `pnpm e2e`, serves exactly these headers, so the e2e suite is the real CSP check. For a host
  that cannot send headers, the build renders the CSP into a `<meta>` tag
  (`src/deploy/pages-headers.ts`), and a second e2e project tests that variant.
- **Strict CSP and components.** Overlays that inject `<style>` tags at runtime are blocked.
  New components are checked in e2e, and replaced with plain components when they need injected
  styles.
- **Supply chain.** `pnpm-workspace.yaml` sets a minimum release age of 7 days, blocks install
  scripts, refuses weaker publish trust than earlier versions and forbids dependencies from git
  or tarball URLs. Exceptions are exact versions with a written reason.
- **Privacy.** `.githooks/pre-commit` and `.githooks/commit-msg` check staged changes, the
  commit identity and the message against a local, gitignored blocklist, and never print what
  matched. `scripts/check-history.sh` and `scripts/check-dist.sh` do the same for the whole
  history and for a build. Hooks are never bypassed.

## Design loop

- The design-system skill holds the visual language: three themes as token sets, one typeface
  family per theme, spacing, radius and motion. Components use tokens, never raw values.
- After each UI change the app is opened with Playwright at 360×800 and 412×915, the
  screenshots are looked at, and the change is iterated at least once. The ui-reviewer agent
  does the same in a fresh context.
- Illustrations are made at design time outside the repo, in one style, and checked in as
  static files under `public/art/`. A test keeps `src/art-manifest.ts` in step with the folder
  and the total under 2 MB.

## CI

`.github/workflows/ci.yml` runs on every push and pull request with read-only permissions:
install with a frozen lockfile, `pnpm check`, `pnpm audit --prod --audit-level=high`, then
`pnpm e2e`. The Playwright report is uploaded when a run fails. Deploy is not configured yet;
see criteria 135–138 in [acceptance-criteria.md](acceptance-criteria.md).

## Setting up a machine

1. Install the Node version in `.node-version` and enable corepack, so that pnpm comes from
   `packageManager`.
2. `pnpm install`. This also points git at `.githooks/`.
3. `pnpm exec playwright install chromium` for the e2e suite.
4. Create `blocklist.local.txt` in the repo root with one term per line. It is gitignored and
   the commit hooks refuse to run without it.
5. `pnpm check` and `pnpm e2e` should both pass before any change is made.

Running Claude Code in a container or another isolated environment with its own home directory
keeps credentials and unrelated files out of reach; the deny rules and the sandbox above assume
no more than that.
