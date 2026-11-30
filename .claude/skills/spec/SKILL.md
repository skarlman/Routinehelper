---
name: spec
description: Interview the user and write a feature spec with testable acceptance criteria to specs/<slug>.md. Writes no code.
disable-model-invocation: true
argument-hint: <idea>
---

# /spec $ARGUMENTS

Write NO code. The goal is a spec that a fresh session can implement without asking anything.

1. Read specs/routinehelper-spec-1.md for the principles, vocabulary and data model.
2. Interview with AskUserQuestion, multiple choice, a few questions at a time: scope (in/out),
   data model and what gets stored (minimize), UI states (loading/empty/error/done, timing),
   Swedish copy (short, shame-free), accessibility, threat notes (untrusted input, storage,
   links, imports), out of scope.
3. Write specs/<slug>.md with: Summary · User stories · Acceptance criteria (numbered, each
   testable as given/when/then) · UI states · Data & storage (keys, schema change → migration?) ·
   Threat notes · Out of scope · Open questions.
4. No personal data in the spec: the repo is public. Use invented names ("Alex", "Sam").
5. Print the path and suggest: new session → `/feature specs/<slug>.md`.
