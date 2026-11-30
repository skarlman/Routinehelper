---
paths: ['src/domain/**', 'src/ports/**', 'src/catalog.ts']
---

# Domain and ports

- src/domain is pure: inputs in, values out. No React, DOM, storage or system clock. Pass `now`
  (from the Clock port) as an argument. ESLint blocks `new Date()` / `Date.now()` here.
- Time logic follows the spec's tables exactly (windows 05:00 / 13:00 / 19:00, 60-minute
  overhang as one named constant, later routine wins on overlap, an evening window past midnight
  belongs to its start day). Watch DST days.
- Ports are small interfaces (Clock, Storage, Sound, WakeLock) with one real adapter each.
  Tests use fakes (`vi.fn()`), never the real adapter.
- Test data via builders, e.g. `aStep().withMinutes(5).onDays('mon')`, not big literals.
- One test per behavior, named after the behavior. Domain coverage should be near 100%.
- The catalog is copied into user data, never referenced: changing src/catalog.ts must never
  change stored PersonData.
