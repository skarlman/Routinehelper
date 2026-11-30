---
name: release
description: Cut a release — bump the version, write a Swedish user-facing changelog entry, tag it, then merge main into prod so CI deploys.
disable-model-invocation: true
argument-hint: '[patch|minor|major]'
---

# /release $ARGUMENTS

Preconditions (stop and report if any fails): on `main`, clean working tree, up to date with
origin, `pnpm check` and `pnpm e2e` green.

1. Bump the version: `pnpm version ${ARGUMENTS:-patch} --no-git-tag-version`.
2. Add a CHANGELOG.md entry in plain Swedish for the family: what changed for them, no jargon,
   no names.
3. Commit `release: vX.Y.Z` and tag `vX.Y.Z` on `main`, push `main` and the tag (the push asks
   the user), and wait for the CI `check` job to go green.
4. Release: `git checkout prod && git merge --ff-only main && git push origin prod`, then
   `git checkout main`. CI's `deploy` job builds and publishes from `prod` (criterion 136).
   Claude never deploys by hand.
