/**
 * Updates every dependency, and pnpm itself, to the newest versions that work together, then
 * proposes a commit. Usage: `pnpm deps:update` from a clean, committed working tree.
 *
 * 1. In-range updates (`pnpm update`, transitive dependencies included) are the floor.
 * 2. For each direct dependency and for pnpm (packageManager), the newest version of every
 *    newer major is a candidate, honoring pnpm's minimumReleaseAge. @types/node stays on the
 *    Node major in .node-version.
 * 3. Combinations are verified the way CI does (pnpm settings unchanged, strict peers,
 *    `pnpm check`, audit, e2e), searching for the newest one that passes (update-deps/plan.ts).
 * 4. The result is left in the working tree with a proposed commit message. If not even the
 *    floor passes, the floor is left in place for inspection.
 */
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import {
  findBestPassing,
  newestPerMajor,
  upgradeOptions,
  withPrefix,
  type Candidate,
  type Choice,
} from './update-deps/plan.ts'

/** The candidate name for pnpm itself (the packageManager field). */
const PNPM = 'pnpm'
/** The only files the script may change. */
const MANAGED = ['package.json', 'pnpm-lock.yaml']
/** Lets pnpm replace node_modules without a prompt when the pnpm version changes. */
const NO_PURGE_PROMPT = '--config.confirm-modules-purge=false'
const BACK_TO_COMMIT =
  'Back to the last commit: git checkout -- . && pnpm install --frozen-lockfile'
const env = { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' }

interface PackageJson {
  packageManager?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

function fail(message: string): never {
  console.error(`\n✗ ${message}`)
  process.exit(1)
}

/** Runs a command and returns its stdout; throws with its stderr when it fails. */
function capture(cmd: string, args: string[]): string {
  const result = spawnSync(cmd, args, { encoding: 'utf8', env })
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed:\n${result.stderr}`)
  }
  return result.stdout
}

/** Runs a command with its output appended to `log`; prints a ✓/✗ line. */
async function runLogged(label: string, cmd: string, args: string[], log: string) {
  const started = Date.now()
  const fd = openSync(log, 'a')
  writeFileSync(fd, `\n$ ${cmd} ${args.join(' ')}\n`)
  const code = await new Promise<number | null>((resolve) => {
    const child = spawn(cmd, args, { stdio: ['ignore', fd, fd], env })
    child.on('close', resolve)
    child.on('error', () => {
      resolve(null)
    })
  })
  closeSync(fd)
  const seconds = Math.round((Date.now() - started) / 1000)
  console.log(`    ${code === 0 ? '✓' : '✗'} ${label} (${String(seconds)}s)`)
  return code === 0
}

function tail(file: string, lines = 20): string {
  return readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n')
}

function readPackageJson(): PackageJson {
  return JSON.parse(readFileSync('package.json', 'utf8')) as PackageJson
}

function pnpmVersion(pkg: PackageJson): string {
  const match = /^pnpm@(\d+\.\d+\.\d+)/.exec(pkg.packageManager ?? '')
  if (!match?.[1]) fail('package.json has no "packageManager": "pnpm@x.y.z" field.')
  return match[1]
}

/** Installed versions of the direct dependencies. */
function installedVersions(): Record<string, string> {
  type Listed = Record<string, { version: string } | undefined>
  const [project] = JSON.parse(capture('pnpm', ['list', '--depth', '0', '--json'])) as [
    { dependencies?: Listed; devDependencies?: Listed },
  ]
  const versions: Record<string, string> = {}
  for (const [name, dep] of Object.entries({
    ...project.dependencies,
    ...project.devDependencies,
  })) {
    if (dep) versions[name] = dep.version
  }
  return versions
}

/** Every top-level setting in pnpm-workspace.yaml as pnpm reads it (JSON, normalized). */
function pnpmSettings(): Record<string, string> {
  const keys = [...readFileSync('pnpm-workspace.yaml', 'utf8').matchAll(/^([A-Za-z][\w-]*):/gm)]
  return Object.fromEntries(
    keys.map(([, key = '']) => {
      const raw = capture('pnpm', ['config', 'get', key, '--json']).trim()
      try {
        return [key, JSON.stringify(JSON.parse(raw))]
      } catch {
        return [key, raw]
      }
    }),
  )
}

/** Files changed in the working tree besides the managed ones. */
function unexpectedChanges(): string[] {
  return capture('git', ['status', '--porcelain'])
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => line.slice(3))
    .filter((file) => !MANAGED.includes(file))
}

/** The newest old-enough version of each major on the registry, newest first. */
async function registryVersions(name: string, minAgeMinutes: number): Promise<string[]> {
  const stdout = await new Promise<string>((resolve, reject) => {
    const child = spawn('pnpm', ['view', name, 'time', 'dist-tags', 'versions', '--json'], { env })
    let out = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve(out)
      else reject(new Error(`pnpm view ${name} failed`))
    })
  })
  const info = JSON.parse(stdout) as {
    time?: unknown
    'dist-tags'?: { latest?: unknown }
    versions?: unknown
  }
  if (typeof info.time !== 'object' || info.time === null) {
    throw new Error(`pnpm view ${name}: no publish times`)
  }
  // `time` keeps unpublished versions; only offer versions that still exist.
  const published = new Set(
    Array.isArray(info.versions) ? (info.versions as unknown[]) : [info.versions],
  )
  const time = Object.fromEntries(
    Object.entries(info.time as Record<string, unknown>).filter(
      (entry): entry is [string, string] => published.has(entry[0]) && typeof entry[1] === 'string',
    ),
  )
  const latestTag = info['dist-tags']?.latest
  if (typeof latestTag !== 'string') throw new Error(`pnpm view ${name}: no latest tag`)
  return newestPerMajor(time, { now: new Date(), minAgeMinutes, latestTag })
}

/** Runs `work` over `items` with at most `limit` running at once. */
async function pool<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array<R>(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index] as T)
    }
  })
  await Promise.all(workers)
  return results
}

function describe(choice: Choice): string {
  const entries = Object.entries(choice)
  if (entries.length === 0) return 'in-range updates only'
  return entries.map(([name, version]) => `${name}@${version}`).join(', ')
}

function checkStartingPoint() {
  if (capture('git', ['status', '--porcelain']).trim() !== '') {
    fail('The working tree is not clean. Commit or stash everything (untracked files too) first.')
  }
  if (spawnSync('git', ['symbolic-ref', '-q', 'HEAD']).status !== 0) {
    fail('HEAD is detached (or a rebase is in progress). Check out a branch first.')
  }
  for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
    if (existsSync(capture('git', ['rev-parse', '--git-path', marker]).trim())) {
      fail(`A ${marker.split('_')[0]?.toLowerCase() ?? ''} is in progress. Finish it first.`)
    }
  }
}

async function main() {
  process.chdir(capture('git', ['rev-parse', '--show-toplevel']).trim())
  checkStartingPoint()
  const logDir = mkdtempSync(join(tmpdir(), 'update-deps-'))
  const setupLog = join(logDir, 'setup.log')
  console.log(`Logs: ${logDir}\n`)

  console.log('• Installing the committed state')
  if (
    !(await runLogged(
      'pnpm install',
      'pnpm',
      ['install', '--frozen-lockfile', NO_PURGE_PROMPT],
      setupLog,
    ))
  ) {
    fail(`Could not install the committed state. See ${setupLog}`)
  }
  const before = installedVersions()
  const pnpmBefore = pnpmVersion(readPackageJson())
  const settings = pnpmSettings()
  const minAgeMinutes = Number(capture('pnpm', ['config', 'get', 'minimumReleaseAge']).trim())
  if (!Number.isInteger(minAgeMinutes) || minAgeMinutes <= 0) {
    fail('pnpm reports no minimumReleaseAge. Refusing to pick versions without a minimum age.')
  }
  const nodeMajor = Number(/\d+/.exec(readFileSync('.node-version', 'utf8'))?.[0])
  if (!Number.isInteger(nodeMajor)) fail('Could not read the Node major from .node-version.')

  console.log('• In-range updates (the floor)')
  const updateLog = join(logDir, 'update.log')
  if (!(await runLogged('pnpm update', 'pnpm', ['update', NO_PURGE_PROMPT], updateLog))) {
    // E.g. a mature package whose exact-pinned platform binaries are still too young for
    // minimumReleaseAge. Direct dependencies are still upgraded below (the newest version of
    // the current major is a candidate); only the transitive refresh waits for a later run.
    const reason = tail(updateLog)
      .split('\n')
      .find((text) => text.includes('ERR_PNPM'))
    console.log(`      ${reason?.trim() ?? `see ${updateLog}`}`)
    console.log('      Using the committed state as the floor; transitive dependencies stay.')
    capture('git', ['checkout', '--', ...MANAGED])
    if (
      !(await runLogged(
        'pnpm install',
        'pnpm',
        ['install', '--frozen-lockfile', NO_PURGE_PROMPT],
        setupLog,
      ))
    ) {
      fail(`Could not reinstall the committed state. See ${setupLog}`)
    }
  }
  if (unexpectedChanges().length > 0) {
    fail(
      `pnpm update changed more than ${MANAGED.join(' and ')}: ${unexpectedChanges().join(', ')}`,
    )
  }
  const floorPackageJson = readFileSync('package.json', 'utf8')
  const floorLockfile = readFileSync('pnpm-lock.yaml', 'utf8')
  const floor = installedVersions()

  console.log('• Looking for newer versions')
  const pkg = JSON.parse(floorPackageJson) as PackageJson
  const specs = { ...pkg.dependencies, ...pkg.devDependencies }
  const names = Object.keys(specs).filter((name) => {
    const spec = specs[name]
    return spec !== undefined && withPrefix(spec, '0.0.0') !== undefined && floor[name]
  })
  const skipped = Object.keys(specs).filter((name) => !names.includes(name))
  const found = await pool([PNPM, ...names], 8, async (name) => {
    const installed = name === PNPM ? pnpmBefore : (floor[name] ?? '')
    // @types/node describes the Node runtime: keep it on the major the app runs on.
    const maxMajor = name === '@types/node' ? nodeMajor : undefined
    try {
      const newest = await registryVersions(name, minAgeMinutes)
      return { name, options: upgradeOptions(installed, newest, maxMajor) }
    } catch (error) {
      console.log(`    ! ${name}: ${String(error)}. Left as it is.`)
      return { name, options: [] }
    }
  })
  const candidates: Candidate[] = found.filter(({ options }) => options.length > 0)
  const fromVersion = (name: string) => (name === PNPM ? pnpmBefore : (floor[name] ?? '?'))
  for (const { name, options } of candidates) {
    console.log(`    ${name} ${fromVersion(name)} → ${options.join(' / ')}`)
  }
  if (candidates.length === 0) console.log('    nothing beyond the in-range updates')
  if (skipped.length > 0) console.log(`    not managed (unusual spec): ${skipped.join(', ')}`)

  const passing = new Map<string, { packageJson: string; lockfile: string }>()
  const key = (choice: Choice) => JSON.stringify(Object.entries(choice).sort())
  let attempts = 0

  const attempt = async (choice: Choice): Promise<boolean> => {
    attempts++
    const log = join(logDir, `attempt-${String(attempts)}.log`)
    console.log(`\n• Attempt ${String(attempts)}: ${describe(choice)}`)
    // Start from the floor, with every other file as committed.
    capture('git', ['checkout', '--', '.', ...MANAGED.map((file) => `:!${file}`)])
    const untracked = unexpectedChanges()
    if (untracked.length > 0) {
      fail(`Files appeared during the run: ${untracked.join(', ')}. Remove them and run again.`)
    }
    const next = JSON.parse(floorPackageJson) as PackageJson
    for (const [name, version] of Object.entries(choice)) {
      if (name === PNPM) {
        next.packageManager = `pnpm@${version}`
        continue
      }
      for (const deps of [next.dependencies, next.devDependencies]) {
        const spec = deps?.[name]
        if (deps && spec !== undefined) deps[name] = withPrefix(spec, version) ?? spec
      }
    }
    writeFileSync('package.json', `${JSON.stringify(next, null, 2)}\n`)
    writeFileSync('pnpm-lock.yaml', floorLockfile)

    // Before anything is installed: the pnpm in use must read the same settings.
    const now = pnpmSettings()
    const lost = Object.keys(settings).filter((setting) => now[setting] !== settings[setting])
    if (lost.length > 0) {
      console.log(`    ✗ pnpm reads these settings differently: ${lost.join(', ')}`)
      return false
    }
    const steps: [string, string[]][] = [
      [
        'install (strict peers)',
        [
          'install',
          '--no-frozen-lockfile',
          '--config.strict-peer-dependencies=true',
          NO_PURGE_PROMPT,
        ],
      ],
      ['pnpm check', ['check']],
      ['audit', ['audit', '--prod', '--audit-level=high']],
      ['Playwright browser', ['exec', 'playwright', 'install', 'chromium']],
      // One retry, as in CI: a flaky test must not hold back a working upgrade.
      ['e2e', ['e2e', '--retries=1']],
    ]
    for (const [label, args] of steps) {
      if (!(await runLogged(label, 'pnpm', args, log))) {
        console.log(`      ${tail(log).replaceAll('\n', '\n      ')}`)
        return false
      }
    }
    // A new pnpm may migrate its config files: that needs a person, not this script.
    const changed = unexpectedChanges()
    if (changed.length > 0) {
      console.log(`    ✗ also changed ${changed.join(', ')}: migrate those by hand`)
      return false
    }
    passing.set(key(choice), {
      packageJson: readFileSync('package.json', 'utf8'),
      lockfile: readFileSync('pnpm-lock.yaml', 'utf8'),
    })
    return true
  }

  const result = await findBestPassing(candidates, attempt)
  capture('git', ['checkout', '--', '.', ...MANAGED.map((file) => `:!${file}`)])

  if (!result.ok) {
    writeFileSync('package.json', floorPackageJson)
    writeFileSync('pnpm-lock.yaml', floorLockfile)
    await runLogged(
      'pnpm install',
      'pnpm',
      ['install', '--frozen-lockfile', NO_PURGE_PROMPT],
      setupLog,
    )
    fail(
      'Even the in-range updates fail verification. They are left in the working tree for\n' +
        `  inspection. Logs: ${logDir}\n  ${BACK_TO_COMMIT}`,
    )
  }

  const chosen = passing.get(key(result.choice))
  if (!chosen) fail('Internal error: the passing state was not recorded.')
  writeFileSync('package.json', chosen.packageJson)
  writeFileSync('pnpm-lock.yaml', chosen.lockfile)
  console.log('\n• Restoring the newest passing state')
  if (
    !(await runLogged(
      'pnpm install',
      'pnpm',
      ['install', '--frozen-lockfile', NO_PURGE_PROMPT],
      setupLog,
    ))
  ) {
    fail(`Could not install the passing state. See ${setupLog}\n  ${BACK_TO_COMMIT}`)
  }

  const after = installedVersions()
  const pnpmAfter = pnpmVersion(readPackageJson())
  const changes = Object.keys(after)
    .filter((name) => before[name] !== after[name])
    .map((name) => `- ${name} ${before[name] ?? '(new)'} → ${after[name] ?? ''}`)
  if (pnpmAfter !== pnpmBefore) changes.unshift(`- pnpm ${pnpmBefore} → ${pnpmAfter}`)
  const held = candidates
    .filter(({ name, options }) => result.choice[name] !== options[0])
    .map(({ name, options }) => {
      const reached = result.choice[name]
      const status =
        reached === undefined ? `kept at ${fromVersion(name)}` : `upgraded only to ${reached}`
      return `- ${name} ${status}: ${options[0] ?? ''} does not pass verification with the rest`
    })

  console.log(`\nDone after ${String(attempts)} attempt(s). Logs: ${logDir}`)
  if (capture('git', ['status', '--porcelain']).trim() === '') {
    console.log('Everything is already up to date (transitive dependencies included).')
    return
  }
  const others = unexpectedChanges()
  if (others.length > 0) {
    fail(
      `Unexpected changes besides ${MANAGED.join(' and ')}: ${others.join(', ')}. Not committing.`,
    )
  }

  const body = [
    changes.length > 0 ? changes.join('\n') : '- transitive dependencies only',
    ...(held.length > 0 ? ['', 'Held back:', ...held] : []),
  ].join('\n')
  const message = `chore: update dependencies\n\n${body}\n`
  console.log(`\n${capture('git', ['diff', '--stat'])}`)
  console.log(`Proposed commit:\n\n${message.replaceAll(/^/gm, '    ')}`)

  if (!process.stdin.isTTY) {
    console.log(
      `Not a terminal: commit it yourself with git add ${MANAGED.join(' ')} && git commit`,
    )
    return
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question('Commit this? [y/N] ')
  rl.close()
  if (answer.trim().toLowerCase() !== 'y') {
    console.log('Not committed. The verified state is in the working tree.')
    return
  }
  capture('git', ['add', ...MANAGED])
  const commit = spawnSync('git', ['commit', '-F', '-'], {
    input: message,
    stdio: ['pipe', 'inherit', 'inherit'],
  })
  if (commit.status !== 0) fail('git commit failed (see the hook output above).')
}

try {
  await main()
} catch (error) {
  fail(`${String(error)}\n  The working tree may hold partial updates. ${BACK_TO_COMMIT}`)
}
