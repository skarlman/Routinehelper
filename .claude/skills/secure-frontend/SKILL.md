---
name: secure-frontend
description: OWASP Top 10:2025 checklist for this client-only SPA — XSS sinks, safe URLs, CSP and headers, supply chain, untrusted storage and imports. Use when rendering user data, building links, touching storage, import/export, dependencies, vite config or deploy/headers, and for security reviews.
---

# Secure frontend checklist

With no server, the attack surface is XSS, misconfigured headers, the dependency tree and
untrusted data in the browser. Headers, ESLint rules and the safeUrl() helper: [owasp.md](owasp.md).

| OWASP 2025                 | Here                                                    | Control (enforced by)                                                            |
| -------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| A01 Access Control         | Bundle + localStorage are readable/editable by anyone   | No hidden features, PINs or admin flags presented as security (review)           |
| A02 Misconfiguration       | Loose CSP/headers, source maps, debug flags             | deploy/headers, no inline scripts (guard hook, e2e header + CSP tests)           |
| A03 Supply chain           | Malicious/compromised npm packages                      | Few deps, lockfile, `pnpm add` asks, minimumReleaseAge, trustPolicy, audit in CI |
| A04 Cryptographic Failures | Secrets in VITE\_\* vars, fake client-side "encryption" | No secrets client-side at all; HTTPS + HSTS                                      |
| A05 Injection              | DOM XSS via HTML sinks, javascript: URLs, eval          | React text only, safeUrl(), Trusted Types (guard hook, ESLint, CSP)              |
| A06 Insecure Design        | Storing more than needed, trusting imports              | Threat notes + data minimization in every spec (/spec)                           |
| A07 Authentication         | Not applicable (no accounts in v1)                      | If ever added: HttpOnly cookies, never tokens in localStorage                    |
| A08 Data Integrity         | Corrupt/tampered storage or import, stale SW            | zod on every read, migrations, backups, autoUpdate SW (tests)                    |
| A09 Logging & Alerting     | Personal data in console, silent failures               | no-console (ESLint), calm user-visible error states                              |
| A10 Exceptional Conditions | Quota, disabled storage, JSON errors crash the app      | Explicit handling, error boundary, fail safe (local-storage skill, tests)        |

Review procedure: grep the diff for HTML sinks, `javascript:`, unvalidated `JSON.parse`, direct
Web Storage use, new dependencies and CSP changes; run `pnpm audit --prod`; report exploitable
findings first with the attack path and a fix.
