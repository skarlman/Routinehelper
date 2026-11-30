---
paths:
  [
    'src/**',
    'index.html',
    'vite.config.ts',
    'deploy/**',
    'package.json',
    'pnpm-workspace.yaml',
    'public/**',
    '.github/**',
  ]
---

# Security baseline (OWASP Top 10:2025 for a client-only SPA)

Details, headers and helpers: the secure-frontend skill.

- A05 Injection: React text rendering only. No HTML sinks, eval or new Function. Links built
  from data go through safeUrl() (http/https/mailto only).
- A08 Integrity: every value read from localStorage or an imported file is zod-parsed; versioned
  migrations; imports have a size limit (1 MB) and a confirmation before replacing data.
- A02 Misconfiguration: no inline scripts or styles, no third-party origins, source maps off in
  production. The CSP lives in deploy/headers; changes need the user's approval.
- A03 Supply chain: every new dependency needs the user's yes; prefer no dependency. Never
  loosen minimumReleaseAge/trustPolicy or add trust exceptions without asking.
- A01/A04/A07: nothing secret client-side, no fake access control (PINs, admin flags).
- A09: no console.log of user data; failures are user-visible, calm and recoverable.
- A10: handle quota/SecurityError/JSON errors explicitly; fail safe, never lose in-memory state.
- postMessage (none in v1): check event.origin against an exact allowlist.
