#!/usr/bin/env bash
# Stop: don't let Claude say "done" with type or lint errors.
# The full test suite stays out of this hook (too slow per turn): tests belong to the
# TDD loop, the verify skill and CI. Gives up after 3 forced retries to avoid loops.
command -v pnpm >/dev/null || export PATH="$HOME/.local/share/fnm/aliases/default/bin:$PATH"

input=$(cat)
cd "$CLAUDE_PROJECT_DIR" || exit 0
git status --porcelain --untracked-files=all | grep -qE '\.(ts|tsx|js)$' || exit 0

session=$(jq -r '.session_id // "unknown"' <<<"$input")
counter="${TMPDIR:-/tmp}/claude-stop-check-$session"

if out=$({ pnpm -s typecheck && pnpm -s lint --max-warnings=0; } 2>&1); then
  rm -f "$counter"
  exit 0
fi

n=$(($(cat "$counter" 2>/dev/null || echo 0) + 1))
echo "$n" >"$counter"
if ((n > 3)); then
  rm -f "$counter"
  jq -n '{systemMessage: "stop-check: typecheck/lint still failing after 3 attempts. Run: pnpm typecheck && pnpm lint"}'
  exit 0
fi
printf '%s\n' "$out" | tail -40 >&2
echo "Typecheck/lint failed (attempt $n of 3). Fix the errors above before finishing." >&2
exit 2
