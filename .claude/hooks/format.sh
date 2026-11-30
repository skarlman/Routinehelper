#!/usr/bin/env bash
# PostToolUse (Edit|Write|MultiEdit): format just the edited file (fast). Never blocks.
command -v pnpm >/dev/null || export PATH="$HOME/.local/share/fnm/aliases/default/bin:$PATH"

f=$(jq -r '.tool_input.file_path // empty')
[[ -z "$f" || "$f" != "$CLAUDE_PROJECT_DIR"/* ]] && exit 0
case "$f" in
  *.ts | *.tsx | *.js | *.mjs | *.css | *.json | *.md | *.html | *.yml | *.yaml)
    cd "$CLAUDE_PROJECT_DIR" && pnpm exec prettier --write --ignore-unknown "$f" >/dev/null 2>&1 ;;
esac
exit 0
