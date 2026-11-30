#!/usr/bin/env bash
# Privacy check of the whole history (specs/acceptance-criteria.md, criterion 120): every commit's
# author, committer, message (with the addresses in its trailers), file paths and added lines,
# and every annotated tag, against the local blocklist; and every identity against the
# anonymous form. Prints commit ids and file paths only: never the blocklist, never the text
# that matched, and no path that itself matches. Exit 1 when anything was found.
# Files are also scanned as bytes, so text inside binary files (image metadata) is covered;
# pictures themselves still need a look by eye.
#
# Usage: scripts/check-history.sh [<rev-list arguments>]   (default: --all)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
source .githooks/blocklist-lib.sh

patterns=$(blocklist_patterns)
trap 'rm -f "$patterns"' EXIT

# Paths as they are, not quoted: a term with å, ä or ö must match in a file name too.
git() { command git -c core.quotePath=false "$@"; }

# An anonymous address: one that cannot receive mail, or a no-reply address.
anonymous='(\.invalid|@users\.noreply\.github\.com|^noreply@anthropic\.com)$'

found=0
report() {
  echo "$1"
  found=1
}
blocked() { grep -qiF -f "$patterns"; }

# $1 = id for the report, $2 = role, $3 = name, $4 = e-mail address
check_identity() {
  if blocked <<<"$3 $4"; then report "$1  $2 identity matches the blocklist"; fi
  if ! grep -qE "$anonymous" <<<"$4"; then report "$1  $2 identity is not anonymous"; fi
}

commits=0
while read -r commit; do
  commits=$((commits + 1))
  short=${commit:0:7}
  check_identity "$short" author "$(git show -s --format=%an "$commit")" "$(git show -s --format=%ae "$commit")"
  check_identity "$short" committer "$(git show -s --format=%cn "$commit")" "$(git show -s --format=%ce "$commit")"
  if git show -s --format=%B "$commit" | blocked; then report "$short  commit message"; fi
  # Co-authored-by, Signed-off-by …: hosting sites link these addresses to accounts.
  while read -r address; do
    if [[ -n "$address" ]] && ! grep -qE "$anonymous" <<<"$address"; then
      report "$short  a trailer names an identity that is not anonymous"
    fi
  done < <(git show -s --format='%(trailers:only,unfold,valueonly)' "$commit" |
    grep -oE '<[^<>]+>' | tr -d '<>' | sort -u || true)
  # File paths, then added lines per file.
  while IFS= read -r path; do
    [[ -n "$path" ]] && report "$short  a file path (not shown)"
  done < <(git show --format= --name-only --diff-filter=ACMR "$commit" | grep -iF -f "$patterns" || true)
  while IFS= read -r path; do
    [[ -z "$path" ]] && continue
    if blocked <<<"$path"; then report "$short  content of a file (path not shown)"; else report "$short  $path"; fi
  done < <(git show -m --format= -U0 --no-color --no-ext-diff --diff-filter=ACMR "$commit" |
    awk '/^\+\+\+ /{file=substr($0,7); next} /^\+/{print file "\t" substr($0,2)}' |
    grep -iF -f "$patterns" | cut -f1 | sort -u || true)
  # Whole files as bytes: binary files (image metadata) and anything a diff would not show.
  while IFS=$'\t' read -r meta path; do
    [[ -z "$path" ]] && continue
    oid=$(cut -d' ' -f4 <<<"$meta")
    if git cat-file blob "$oid" | grep -aqiF -f "$patterns"; then
      if blocked <<<"$path"; then report "$short  content of a file (path not shown)"; else report "$short  $path (file content)"; fi
    fi
  done < <(git diff-tree -r -m --root --no-commit-id --diff-filter=ACMR "$commit" | sort -u)
done < <(git rev-list "${@:---all}")

# Annotated tags carry their own identity and message.
tags=0
while read -r type ref; do
  [[ "$type" == tag ]] || continue
  tags=$((tags + 1))
  name=${ref#refs/tags/}
  label="tag"
  blocked <<<"$name" && report "tag  a tag name (not shown)" || label="tag $name"
  check_identity "$label" tagger "$(git for-each-ref --format='%(taggername)' "$ref")" \
    "$(git for-each-ref --format='%(taggeremail:trim)' "$ref")"
  if git for-each-ref --format='%(contents)' "$ref" | blocked; then report "$label  tag message"; fi
done < <(git for-each-ref refs/tags --format='%(objecttype) %(refname)')

if [[ $found -ne 0 ]]; then
  echo "check-history: findings above ($commits commits, $tags annotated tags checked). Nothing may be pushed to a public remote before they are dealt with." >&2
  exit 1
fi
echo "check-history: $commits commits and $tags annotated tags checked, nothing found."
