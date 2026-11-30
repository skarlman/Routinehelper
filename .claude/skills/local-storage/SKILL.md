---
name: local-storage
description: How Rutinappen persists data in localStorage — the storage port, versioned keys (rutin:v1:*), zod validation, migrations, backups of unreadable data, quota errors, cross-tab sync, export/import. Use when adding or changing any persisted state.
---

# Persistence

- Only src/ports/storage\* touches localStorage (guard hook + ESLint). Everything else gets the
  Storage port; tests use an in-memory fake.
- Keys (spec "Data och kompatibilitet"): `rutin:v1:settings`, `rutin:v1:people`,
  `rutin:v1:person:<id>`, `rutin:v1:session:<id>`. Backups: `rutin:backup:<timestamp>`.
- Every stored shape has a zod schema and a `schemaVersion`. At start-up a chain of migrations
  (1→2→…) runs over all stored data BEFORE anything renders. Migrations are pure functions in
  src/domain.
- Read: try/catch JSON.parse → schema.safeParse → on failure copy the raw value to
  `rutin:backup:<timestamp>`, use the default and tell the user calmly. Never silently replace.
- Write: catch QuotaExceededError/SecurityError (storage full or disabled); tell the user, never
  lose in-memory state.
- React: store hooks via useSyncExternalStore; subscribe to the `storage` event for cross-tab sync.
- Durability: call navigator.storage.persist() once. Export/import is JSON of the current
  person's PersonData. Import is untrusted input: size limit (1 MB), zod parse, run migrations,
  confirm before replacing.
- The catalog (src/catalog.ts) is copied into user data, never referenced, so a deploy never
  changes stored routines.
- Sessions (checked steps, chimes played, today's transport override) are deleted when the
  routine window closes. No history, no statistics.
- Never store secrets or data the feature doesn't need. No "encryption" with a key that lives in
  the browser.
- Tests: every schema change gets a migration test from each previous version, a corrupt-JSON
  test (backup written, default used) and a quota test (mock setItem to throw).
