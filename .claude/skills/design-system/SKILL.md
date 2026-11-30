---
name: design-system
description: Rutinappen's visual language and component rules (React + Tailwind v4 + shadcn/ui + anidoodle art). Use when creating or restyling any UI, choosing colors, type or spacing, or adding illustrations. Use together with frontend-design.
---

# Design system

Read [tokens.md](tokens.md) before styling. The spec's principles win every trade-off: enkelt
före komplett, minsta möjliga energi, ingen skam, bara det som gäller nu, tid som orientering.

- Aesthetic: warm, cozy and calm; pastel pencil-and-watercolor art; generous whitespace; one
  accent color; one thing in focus per screen; one primary action per screen.
- Tokens live in src/styles/tokens.css. Use token utilities only: no raw hex/oklch, no arbitrary
  values like `p-[13px]` unless tokens.md allows them. A new token goes into tokens.css AND
  tokens.md.
- Compose from src/ui/primitives (shadcn). New primitive: `pnpm dlx shadcn@latest add <name>`
  (asks the user), then theme it with tokens. Overlays (sheet, dialog, toast) may inject <style>
  at runtime, which the CSP blocks: prove each new one in `pnpm e2e`.
- Every screen: loading, empty and error states; 360px first; portrait; visible focus; 48px touch
  targets (`min-h-touch`); respects prefers-reduced-motion; contrast ≥ 4.5:1.
- No red, no warning colors, no "late" states; the time-timer never changes color and never shows
  seconds.
- Emoji on every step. An illustration from public/art/ (looked up by catalogId) replaces the
  emoji only when it exists.
- Done = Playwright MCP screenshots at 360×800 and 412×915 that you have looked at and compared to
  the intent. Iterate at least once. Light mode only (no dark mode in v1).

## Art (anidoodle)

- One anidoodle style for the whole app, recorded in tokens.md; the palette comes from the art.
- Work in a separate anidoodle workspace (e.g. ~/art), never inside this repo's dependency tree.
  Export stills (WebP/PNG) and transparent animations (APNG/WebM) into public/art/. No
  `<ani-doodle>` runtime element in v1.
- Every animation respects prefers-reduced-motion with a still fallback. Decorative art gets
  `alt=""`; informative art gets real alt text (Swedish).
- Budget: all art together under ~2 MB, each file ideally under 100 KB (it is precached). Check
  exports with anidoodle's gate.mjs / verify-export.mjs.
- Missing art never blocks a release: the emoji fallback always works.
