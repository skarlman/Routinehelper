#!/usr/bin/env bash
# Privacy check of a build (specs/acceptance-criteria.md, criterion 121): every file under the given
# directory, its path and its bytes, against the local blocklist. Prints file paths only:
# never the blocklist, never the text that matched, and no path that itself matches.
# Exit 1 when anything was found, or when the directory is missing or empty.
#
# Usage: scripts/check-dist.sh [<directory>]   (default: dist)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
source .githooks/blocklist-lib.sh

dir=${1:-dist}
dir=${dir%/}
if [[ ! -d "$dir" ]]; then
  echo "check-dist: $dir does not exist. Build first (pnpm build)." >&2
  exit 1
fi

patterns=$(blocklist_patterns)
trap 'rm -f "$patterns"' EXIT

# grep exits 0 on a match, 1 on none and 2 on an error: an unreadable file must not pass.
matches() {
  local status=0
  grep -aqiF -f "$patterns" "$@" || status=$?
  if [[ $status -gt 1 ]]; then
    echo "check-dist: could not read a file; nothing was proven." >&2
    exit 1
  fi
  return "$status"
}

# The directory's own name is only shown when it is clean.
shown=$dir
if matches <<<"$dir"; then shown="the given directory"; fi

list=$(mktemp)
trap 'rm -f "$patterns" "$list"' EXIT
find "$dir" -type f -print0 >"$list"

found=0
files=0
while IFS= read -r -d '' file; do
  files=$((files + 1))
  # The path inside the build only: where the build lies on this machine is not published.
  if matches <<<"${file#"$dir"/}"; then
    echo "a file path (not shown)"
    found=1
  elif matches -- "$file"; then
    echo "${file#"$dir"/}"
    found=1
  fi
done <"$list"

if [[ $files -eq 0 ]]; then
  echo "check-dist: $shown is empty. Build first (pnpm build)." >&2
  exit 1
fi
if [[ $found -ne 0 ]]; then
  echo "check-dist: findings above ($files files checked). Do not publish this build." >&2
  exit 1
fi
echo "check-dist: $files files in $shown checked, nothing found."
