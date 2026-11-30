#!/usr/bin/env bash
# PreToolUse (Edit|Write|MultiEdit): hard rules that hold in every permission mode.
#   exit 2      -> blocked; stderr goes back to Claude as the reason.
#   "ask" JSON  -> forces a permission prompt so the user decides.
set -uo pipefail

input=$(cat)
f=$(jq -r '.tool_input.file_path // empty' <<<"$input")
[[ -z "$f" ]] && exit 0
rel=${f#"${CLAUDE_PROJECT_DIR:-$PWD}"/}
new=$(jq -r '[.tool_input.content, .tool_input.new_string, (.tool_input.edits[]?.new_string)]
  | map(select(. != null)) | join("\n")' <<<"$input")

ask() {
  jq -n --arg reason "$1" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $reason}}'
  exit 0
}

case "$rel" in
  .env | .env.* | */.env | */.env.*)
    echo "Blocked: $rel may hold secrets. Ask the user to edit it." >&2
    exit 2 ;;
  pnpm-lock.yaml)
    echo "Blocked: never hand-edit pnpm-lock.yaml. Change dependencies with pnpm (the user approves pnpm add/remove)." >&2
    exit 2 ;;
  blocklist.local.txt)
    echo "Blocked: the privacy blocklist belongs to the user. Ask them to edit it." >&2
    exit 2 ;;
  deploy/headers)
    ask "CSP/security headers change (deploy/headers). Claude must explain why; the user decides." ;;
  .claude/settings.json | .claude/hooks/* | .githooks/* | pnpm-workspace.yaml | .github/workflows/*)
    ask "Change to a guard rail ($rel). The user decides." ;;
esac

if [[ "$rel" == src/* ]]; then
  if grep -En 'dangerouslySetInnerHTML|\beval\(|new Function\(|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write' <<<"$new" >&2; then
    echo "Blocked: HTML/code-execution sink (OWASP A05). Render as text with React, or ask the user about an approved sanitizer." >&2
    exit 2
  fi
  if [[ "$rel" != src/ports/storage* ]] && grep -En '\b(localStorage|sessionStorage)\b' <<<"$new" >&2; then
    echo "Blocked: only src/ports/storage* may touch Web Storage. Go through the storage port." >&2
    exit 2
  fi
fi
exit 0
