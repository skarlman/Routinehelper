---
name: tdd
description: Red-green-refactor workflow with Vitest + Testing Library for Rutinappen. Use when adding or changing behavior, fixing a bug, or when the user says TDD.
---

# TDD loop

1. Restate the behavior as 1–5 test cases ("given … when … then …"). Ask if anything is
   ambiguous.
2. Write ONLY tests. Domain logic: src/domain/\*.test.ts, pure, with an injected `now` and
   builders (`aStep().withMinutes(5).onDays('mon')`). Components: Testing Library by role/label
   with userEvent; time via vi.useFakeTimers() + vi.setSystemTime(). One test per behavior,
   named after the behavior.
3. Run `pnpm test <file>` and confirm the tests FAIL for the right reason. Paste the output.
4. `git commit -m "test: <behavior>"`. The tests are now frozen.
5. Implement minimally until green, then refactor while green. Never edit a frozen test to make
   it pass; if a test is wrong, stop and ask.
6. Finish with `pnpm typecheck && pnpm lint` and report the evidence.
