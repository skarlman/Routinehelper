---
name: verify
description: Pre-commit verification gate for Rutinappen — full check, production build and Playwright smoke tests with the production headers. Use before every commit and before saying a feature is done.
---

# Verify

Run in order; stop at the first failure, fix it, then start again from step 1.

1. `pnpm check`: typecheck, lint with zero warnings, format check, unit tests with coverage.
2. `pnpm e2e`: production build, `vite preview` with deploy/headers, Playwright in an Android
   Chrome viewport (no console errors, no CSP/Trusted Types violations, service worker + offline,
   axe).
3. `git status` and `git diff --stat`: no stray files; nothing personal (real names, places,
   schools) in the diff or in screenshots.

Report each command with the tail of its output. If a step was skipped, say so.
On `git commit` the privacy hook runs; if it blocks, remove the personal data. Never use
`--no-verify`.
