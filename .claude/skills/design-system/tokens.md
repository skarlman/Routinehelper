# Tokens (src/styles/tokens.css)

**Status: PROVISIONAL.** Decide the direction once: run frontend-design on the Nu view and ask
for 2–3 distinct directions (typography, palette, density, motion). Pick one together with an
anidoodle style, then rewrite this file and tokens.css from the art's palette.

| Token                       | Utilities                                           | Use                                         |
| --------------------------- | --------------------------------------------------- | ------------------------------------------- |
| background / foreground     | `bg-background`, `text-foreground`                  | page, body text                             |
| card (+foreground)          | `bg-card`                                           | Nu card, sheets                             |
| primary (+foreground)       | `bg-primary`, `text-primary-foreground`             | the one primary action ("Klart ✓")          |
| secondary, muted            | `bg-secondary`, `bg-muted`, `text-muted-foreground` | secondary actions, done steps, hints        |
| accent                      | `bg-accent`                                         | celebration, gentle highlight               |
| destructive                 | `text-destructive`                                  | "Ta bort" only; deliberately brown, not red |
| border, input, ring         | `border-border`, `ring-ring`                        | outlines, focus                             |
| timer, timer-track          | `fill-timer`, `fill-timer-track`                    | time-timer disc (never changes color)       |
| radius (1rem)               | `rounded-lg`, `rounded-xl` …                        | soft, rounded shapes                        |
| spacing-touch (3rem = 48px) | `min-h-touch`, `size-touch`                         | every tap target                            |

**Typography:** system font for now. Pick one self-hosted variable font with the direction
(`font-src 'self'`; no font CDN). At most two weights. Max line length 65ch. Large type on the Nu
card; short labels everywhere.

**Arbitrary values allowed:** none yet.

**Art style (anidoodle):** not chosen yet. Record the style name and its palette here.

**Motion:** short, soft, never blinking or fast. prefers-reduced-motion → still image.
