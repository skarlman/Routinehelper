---
paths: ['src/**/*.{ts,tsx}']
---

# React and UI code

- Function components + hooks. Logic lives in src/domain (pure) or in hooks, so it is
  unit-testable without rendering.
- State: useState/useReducer first; persisted state via store hooks built on
  useSyncExternalStore over the storage port.
- No `any`, no non-null `!` on external data.
- Accessibility is part of done: semantic elements, labels on inputs, visible focus, 48px touch
  targets (`min-h-touch`), emoji `aria-hidden` next to a text label.
- Tests query by role/label (getByRole, getByText), use userEvent, never CSS classes or test ids.
- Time-dependent UI tests use vi.useFakeTimers() + vi.setSystemTime(); never the real clock.
- Error boundary with a calm recovery action; never show stack traces.
- Copy is Swedish, short and shame-free. One thing in focus per screen.
