/**
 * Pure planning logic for scripts/update-deps.ts: which versions to try, and the search for the
 * newest combination that passes verification. No I/O; the verifier is passed in.
 */

/** A stable x.y.z version as numbers, or undefined for prereleases and anything else. */
function parseStable(version: string): [number, number, number] | undefined {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) return undefined
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function major(version: string): number {
  return parseStable(version)?.[0] ?? Number.NaN
}

/** The compatibility line of a version, as caret ranges see it: the major, or 0.minor. */
function line(version: string): string {
  const [x = 0, y = 0] = parseStable(version) ?? []
  return x > 0 ? String(x) : `0.${String(y)}`
}

/** Compares two stable versions; negative when a < b. */
export function compareVersions(a: string, b: string): number {
  const x = parseStable(a) ?? [0, 0, 0]
  const y = parseStable(b) ?? [0, 0, 0]
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}

/**
 * The newest stable version of each major (each 0.x minor), newest first. `time` is the registry's
 * version → publish date map. Versions younger than the minimum release age (pnpm's
 * `minimumReleaseAge`, in minutes) and versions above the `latest` dist-tag are left out.
 */
export function newestPerMajor(
  time: Record<string, string>,
  opts: { now: Date; minAgeMinutes: number; latestTag?: string },
): string[] {
  const cutoff = opts.now.getTime() - opts.minAgeMinutes * 60_000
  const newest = new Map<string, string>()
  for (const [version, published] of Object.entries(time)) {
    if (!parseStable(version)) continue
    // Written so that an unreadable date (NaN) counts as too young: fail closed.
    if (!(Date.parse(published) <= cutoff)) continue
    if (opts.latestTag !== undefined) {
      if (!parseStable(opts.latestTag)) continue
      if (compareVersions(version, opts.latestTag) > 0) continue
    }
    const current = newest.get(line(version))
    if (current === undefined || compareVersions(version, current) > 0) {
      newest.set(line(version), version)
    }
  }
  return [...newest.values()].sort((a, b) => compareVersions(b, a))
}

/** The versions from `newest` worth trying over `installed`, newest first, up to `maxMajor`. */
export function upgradeOptions(installed: string, newest: string[], maxMajor?: number): string[] {
  if (!parseStable(installed)) return []
  return newest.filter(
    (version) =>
      compareVersions(version, installed) > 0 &&
      (maxMajor === undefined || major(version) <= maxMajor),
  )
}

/** The spec for `version` in the range style of `spec` (^, ~ or exact); undefined if unsure. */
export function withPrefix(spec: string, version: string): string | undefined {
  const match = /^([~^]?)\d+\.\d+\.\d+$/.exec(spec)
  return match ? `${match[1] ?? ''}${version}` : undefined
}

/** A package that can be upgraded past the floor, with the versions to try, newest first. */
export interface Candidate {
  name: string
  options: string[]
}

/** Package → chosen version. A package that is absent stays at the floor. */
export type Choice = Record<string, string>

export type SearchResult = { ok: true; choice: Choice } | { ok: false }

/**
 * Finds the newest combination that passes `attempt`, cheapest guesses first:
 * 1. everything at its newest (the usual case: one attempt);
 * 2. the floor (all in-range updates only); if even that fails, stop: nothing to search;
 * 3. everything at its newest except one package one step down: finds a single misfit
 *    while packages that need each other stay upgraded together;
 * 4. otherwise, starting from the floor, add one package at a time at the newest version
 *    that still passes.
 */
export async function findBestPassing(
  candidates: Candidate[],
  verify: (choice: Choice) => Promise<boolean>,
): Promise<SearchResult> {
  // Every verification is a full check + e2e run: never repeat one.
  const verified = new Map<string, boolean>()
  const attempt = async (choice: Choice) => {
    const key = JSON.stringify(Object.entries(choice).sort())
    let passed = verified.get(key)
    if (passed === undefined) {
      passed = await verify(choice)
      verified.set(key, passed)
    }
    return passed
  }

  const newest: Choice = {}
  for (const { name, options } of candidates) {
    if (options[0] !== undefined) newest[name] = options[0]
  }
  if (await attempt(newest)) return { ok: true, choice: newest }
  if (Object.keys(newest).length === 0) return { ok: false }
  if (!(await attempt({}))) return { ok: false }

  for (const { name, options } of candidates) {
    if (options[0] === undefined) continue
    const next = options[1]
    const choice = Object.fromEntries(
      Object.entries(newest).filter(([other]) => other !== name || next !== undefined),
    )
    if (next !== undefined) choice[name] = next
    if (await attempt(choice)) return { ok: true, choice }
  }

  const accepted: Choice = {}
  for (const { name, options } of candidates) {
    for (const version of options) {
      if (await attempt({ ...accepted, [name]: version })) {
        accepted[name] = version
        break
      }
    }
  }
  return { ok: true, choice: accepted }
}
