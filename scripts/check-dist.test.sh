#!/usr/bin/env bash
# Tests of scripts/check-dist.sh with an invented blocklist in a temporary directory.
# The real blocklist is never read. Usage: scripts/check-dist.test.sh
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"

work=$(mktemp -d)
trap 'chmod -R u+rw "$work" 2>/dev/null; rm -rf "$work"' EXIT
export ROUTINE_BLOCKLIST="$work/blocklist.txt"
# Invented terms: one plain, one with a Swedish letter in lower case.
printf '# a comment\nzorblat\nåkebacke\n' >"$ROUTINE_BLOCKLIST"

failures=0
# $1 = name, $2 = expected exit code, $3 = directory; the output must never show a term.
expect() {
  local name=$1 want=$2 dir=$3 out status=0
  out=$(scripts/check-dist.sh "$dir" 2>&1) || status=$?
  if [[ $status -ne $want ]]; then
    echo "FAIL $name: exit $status, expected $want"
    failures=$((failures + 1))
  elif grep -qiE 'zorblat|åkebacke' <<<"$out"; then
    echo "FAIL $name: the output shows a blocklist term"
    failures=$((failures + 1))
  else
    echo "ok   $name"
  fi
  last_output=$out
}
fresh() {
  rm -rf "$work/dist"
  mkdir -p "$work/dist/assets"
  echo 'console.log("hello")' >"$work/dist/assets/app.js"
}

fresh
expect "a clean build passes" 0 "$work/dist"

fresh
echo 'const a = "Zorblat"' >"$work/dist/assets/hit.js"
expect "a term in a file is found, whatever its case" 1 "$work/dist"
grep -q 'assets/hit.js' <<<"$last_output" || { echo "FAIL the file with the term is not named"; failures=$((failures + 1)); }

fresh
echo 'ÅKEBACKE' >"$work/dist/assets/upper.txt"
expect "a term with a Swedish letter is found in upper case" 1 "$work/dist"

fresh
printf 'RIFF\0\0\0\0 zorblat \0\377' >"$work/dist/assets/picture.webp"
expect "a term inside a binary file is found" 1 "$work/dist"

fresh
echo 'fine' >"$work/dist/assets/zorblat.txt"
expect "a term in a file name is found and the name is not shown" 1 "$work/dist"

fresh
echo 'fine' >"$work/dist/assets/-n odd
name.txt"
expect "odd file names do not break the scan" 0 "$work/dist"

fresh
mkdir -p "$work/zorblat"
mv "$work/dist" "$work/zorblat/dist"
expect "a term in the path TO the build is not a finding" 0 "$work/zorblat/dist"
rm -rf "$work/zorblat"

fresh
echo 'zorblat' >"$work/dist/assets/locked.txt"
chmod 000 "$work/dist/assets/locked.txt"
if [[ -r "$work/dist/assets/locked.txt" ]]; then
  echo "skip an unreadable file fails the check (running as a user who can read anything)"
else
  expect "an unreadable file fails the check" 1 "$work/dist"
fi
chmod 600 "$work/dist/assets/locked.txt"

rm -rf "$work/dist"
mkdir "$work/dist"
expect "an empty build fails" 1 "$work/dist"
expect "a missing build fails" 1 "$work/nowhere"

fresh
ROUTINE_BLOCKLIST="$work/missing.txt" expect "a missing blocklist fails" 1 "$work/dist"

if [[ $failures -ne 0 ]]; then
  echo "check-dist.test: $failures failed" >&2
  exit 1
fi
echo "check-dist.test: all passed"
