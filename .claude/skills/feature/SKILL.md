---
name: feature
description: Implement a feature from a spec file — plan, failing tests, implementation, reviews, verify.
disable-model-invocation: true
argument-hint: <spec path>
---

# /feature $ARGUMENTS

1. Read the spec ($ARGUMENTS) and CLAUDE.md. Enter plan mode and present the plan: files, the
   test list mapped to acceptance criteria, storage/migration impact. Wait for approval.
2. Use the test-writer agent to write failing tests for every acceptance criterion. Confirm they
   fail for the right reason, then commit them (`test: <feature>`). The tests are now frozen.
3. Implement until green (tdd skill). Never edit frozen tests; if one is wrong, stop and ask.
4. UI changes: look at Playwright MCP screenshots at 360×800 and 412×915 and iterate at least
   once.
5. Reviews, in parallel: code-reviewer (always), ui-reviewer (UI changed), security-reviewer
   (storage, import/export, links, headers, dependencies or vite config changed). Fix every
   Critical finding; list the rest for the user.
6. Run the verify skill and report the tails of `pnpm check` and `pnpm e2e`. Don't make the
   final commit unless the user asks.
