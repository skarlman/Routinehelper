---
name: release
description: Cut a release — bump the version, write a Swedish user-facing changelog entry, tag and push the tag so CI deploys.
disable-model-invocation: true
argument-hint: '[patch|minor|major]'
---

# /release $ARGUMENTS

Preconditions (stop and report if any fails): on `main`, clean working tree, up to date with
origin, `pnpm check` and `pnpm e2e` green.

1. Bump the version: `pnpm version ${ARGUMENTS:-patch} --no-git-tag-version`.
2. Add a CHANGELOG.md entry in plain Swedish for the family: what changed for them, no jargon,
   no names.
3. Commit `release: vX.Y.Z`, tag `vX.Y.Z`, then push the commit and the tag (the push asks the
   user).
4. CI builds and deploys from the tag. Claude never deploys by hand.

Deploy is not configured yet: until .github/workflows has a deploy job, stop after step 3 and say
so.
