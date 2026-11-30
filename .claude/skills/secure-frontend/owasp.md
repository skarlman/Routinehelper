# OWASP details for Rutinappen

## Production headers

Source of truth: `deploy/headers`. `pnpm preview` and `pnpm e2e` serve exactly these headers;
the e2e suite fails on any console error or CSP/Trusted Types violation, and a self-test proves
the watcher catches real violations. Trusted Types (Chromium only) is report-only; enforce it once
e2e has stayed clean. Changes to deploy/headers trigger a permission prompt.

## ESLint security rules (eslint.config.js)

- `no-eval`, `@typescript-eslint/no-implied-eval`, `no-new-func`, `no-script-url`
- `no-unsanitized/method`, `no-unsanitized/property`
- `no-restricted-syntax`: `dangerouslySetInnerHTML`
- `no-restricted-globals` / `no-restricted-properties`: localStorage/sessionStorage outside
  src/ports/storage\*
- `no-console` (warn/error allowed)
- src/domain: no React imports, no DOM globals, no `new Date()` / `Date.now()`

## Safe links

Any URL that comes from data (user input, storage, imports) goes through this before `href`:

```ts
export function safeUrl(input: string): string | undefined {
  try {
    const u = new URL(input, window.location.origin)
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : undefined
  } catch {
    return undefined
  }
}
```

## Imports (Importera)

- Read with `File.text()` after checking `file.size <= 1_000_000`.
- `JSON.parse` in try/catch → zod `safeParse` of the exported shape → run migrations → show a
  short preview → replace only after confirmation.
- Never `eval`, never trust `schemaVersion` without validating the rest.

## Also

- postMessage: check `event.origin` against an exact allowlist (none needed in v1).
- Production source maps stay off (`build.sourcemap: false`).
- `VITE_*` env vars end up in the public bundle; they are never secret.
- localStorage is readable by any script on the origin (OWASP HTML5 cheat sheet): nothing
  sensitive goes there, and it never implies authentication.
