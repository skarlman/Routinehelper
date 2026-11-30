# Shared helpers for the privacy hooks (spec: "Spärr mot läckor").
# The blocklist is a LOCAL file that is never committed: one term per line (names,
# places, schools, company, e-mail fragments …), "#" starts a comment. Matching is
# case-insensitive substring matching. Override the path with ROUTINE_BLOCKLIST.
# shellcheck shell=bash

export LC_ALL=C.UTF-8

blocklist_patterns() {
  local root list
  root=$(git rev-parse --show-toplevel)
  list="${ROUTINE_BLOCKLIST:-$root/blocklist.local.txt}"
  if [[ ! -f "$list" ]]; then
    echo "privacy hook: blocklist missing ($list)." >&2
    echo "Create it with one name/place/term per line. It is gitignored; never commit it." >&2
    return 1
  fi
  local patterns
  patterns=$(mktemp)
  sed -e 's/#.*$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' "$list" | grep -v '^$' >"$patterns" || true
  if [[ ! -s "$patterns" ]]; then
    rm -f "$patterns"
    echo "privacy hook: blocklist $list is empty." >&2
    return 1
  fi
  echo "$patterns"
}
