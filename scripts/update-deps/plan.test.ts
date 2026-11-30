import { describe, expect, it } from 'vitest'
import {
  compareVersions,
  findBestPassing,
  newestPerMajor,
  upgradeOptions,
  withPrefix,
  type Candidate,
  type Choice,
} from './plan.ts'

const now = new Date('2026-11-24T12:00:00Z')
const week = 7 * 24 * 60

describe('compareVersions', () => {
  it('orders by major, minor and patch numerically', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0)
    expect(compareVersions('2.0.0', '10.0.0')).toBeLessThan(0)
    expect(compareVersions('3.1.4', '3.1.4')).toBe(0)
  })
})

describe('newestPerMajor', () => {
  const time = {
    created: '2020-01-01T00:00:00Z',
    modified: '2026-11-24T00:00:00Z',
    '5.0.0': '2025-01-01T00:00:00Z',
    '5.2.1': '2025-06-01T00:00:00Z',
    '6.0.0': '2026-01-01T00:00:00Z',
    '6.1.0': '2026-11-01T00:00:00Z',
    '6.2.0': '2026-11-23T00:00:00Z', // younger than the minimum age
    '7.0.0-rc.1': '2026-10-01T00:00:00Z', // prerelease
    '7.1.0-dev.20261101': '2026-11-01T00:00:00Z', // prerelease
  }

  it('returns the newest old-enough stable version of each major, newest first', () => {
    expect(newestPerMajor(time, { now, minAgeMinutes: week })).toEqual(['6.1.0', '5.2.1'])
  })

  it('includes young versions when there is no minimum age', () => {
    expect(newestPerMajor(time, { now, minAgeMinutes: 0 })[0]).toBe('6.2.0')
  })

  it('never goes past the latest dist-tag', () => {
    expect(newestPerMajor(time, { now, minAgeMinutes: 0, latestTag: '5.2.1' })).toEqual(['5.2.1'])
  })

  it('offers nothing when the latest dist-tag is not a stable version', () => {
    expect(newestPerMajor(time, { now, minAgeMinutes: 0, latestTag: '7.0.0-rc.1' })).toEqual([])
  })

  it('treats a version with an unreadable publish date as too young', () => {
    const odd = { '1.0.0': '2020-01-01T00:00:00Z', '1.1.0': 'not a date' }
    expect(newestPerMajor(odd, { now, minAgeMinutes: week })).toEqual(['1.0.0'])
  })

  it('treats each 0.x minor as its own major, as caret ranges do', () => {
    const zero = {
      '0.3.1': '2025-01-01T00:00:00Z',
      '0.4.0': '2025-02-01T00:00:00Z',
      '0.4.2': '2025-03-01T00:00:00Z',
      '1.0.0': '2025-04-01T00:00:00Z',
    }
    expect(newestPerMajor(zero, { now, minAgeMinutes: week })).toEqual(['1.0.0', '0.4.2', '0.3.1'])
  })
})

describe('upgradeOptions', () => {
  const newest = ['26.6.6', '25.3.0', '24.20.0', '22.1.0']

  it('keeps only versions newer than the installed one', () => {
    expect(upgradeOptions('24.19.2', newest)).toEqual(['26.6.6', '25.3.0', '24.20.0'])
  })

  it('caps the major when a constraint says so', () => {
    expect(upgradeOptions('24.19.2', newest, 24)).toEqual(['24.20.0'])
  })

  it('is empty when the installed version is the newest', () => {
    expect(upgradeOptions('26.6.6', newest)).toEqual([])
  })

  it('offers nothing when the installed version is not a stable version', () => {
    expect(upgradeOptions('25.0.0-beta.1', newest)).toEqual([])
    expect(upgradeOptions('link:../local', newest)).toEqual([])
  })
})

describe('withPrefix', () => {
  it('keeps the range style of the current spec', () => {
    expect(withPrefix('^1.2.3', '2.0.0')).toBe('^2.0.0')
    expect(withPrefix('~6.0.3', '7.0.2')).toBe('~7.0.2')
    expect(withPrefix('4.23.0', '4.24.1')).toBe('4.24.1')
  })

  it('leaves specs it cannot rewrite safely alone', () => {
    expect(withPrefix('workspace:*', '1.0.0')).toBeUndefined()
    expect(withPrefix('>=1 <3', '3.0.0')).toBeUndefined()
    expect(withPrefix('github:owner/repo', '1.0.0')).toBeUndefined()
    expect(withPrefix('latest', '1.0.0')).toBeUndefined()
  })
})

describe('findBestPassing', () => {
  // A fake verifier: `ok` decides whether a combination passes; every attempt is recorded.
  function verifier(ok: (choice: Choice) => boolean) {
    const tried: Choice[] = []
    return {
      tried,
      attempt: (choice: Choice) => {
        tried.push(choice)
        return Promise.resolve(ok(choice))
      },
    }
  }

  const candidates: Candidate[] = [
    { name: 'a', options: ['3.0.0', '2.0.0'] },
    { name: 'b', options: ['5.0.0'] },
    { name: 'c', options: ['9.0.0'] },
  ]

  it('takes everything at the newest when that passes, in one attempt', async () => {
    const v = verifier(() => true)
    const result = await findBestPassing(candidates, v.attempt)
    expect(result).toEqual({ ok: true, choice: { a: '3.0.0', b: '5.0.0', c: '9.0.0' } })
    expect(v.tried).toHaveLength(1)
  })

  it('verifies the floor when there is nothing to upgrade', async () => {
    const v = verifier(() => true)
    expect(await findBestPassing([], v.attempt)).toEqual({ ok: true, choice: {} })
    expect(v.tried).toEqual([{}])
  })

  it('reports a failing floor and stops searching', async () => {
    const v = verifier(() => false)
    expect(await findBestPassing(candidates, v.attempt)).toEqual({ ok: false })
    expect(v.tried).toHaveLength(2) // the newest of everything, then the floor
  })

  it('steps a single package down when it does not fit with the rest', async () => {
    // Like TypeScript 7 against typescript-eslint: b@5 never fits.
    const v = verifier((choice) => choice.b !== '5.0.0')
    const result = await findBestPassing(candidates, v.attempt)
    expect(result).toEqual({ ok: true, choice: { a: '3.0.0', c: '9.0.0' } })
  })

  it('steps down one major at a time before giving up on a package', async () => {
    const v = verifier((choice) => choice.a !== '3.0.0')
    const result = await findBestPassing(candidates, v.attempt)
    expect(result).toEqual({ ok: true, choice: { a: '2.0.0', b: '5.0.0', c: '9.0.0' } })
  })

  it('keeps packages that only work together upgraded together', async () => {
    // a@3 and c@9 need each other (like vitest and @vitest/coverage-v8); b@5 is broken.
    const v = verifier(
      (choice) => choice.b === undefined && (choice.a === '3.0.0') === (choice.c === '9.0.0'),
    )
    const result = await findBestPassing(candidates, v.attempt)
    expect(result).toEqual({ ok: true, choice: { a: '3.0.0', c: '9.0.0' } })
  })

  it('finds the largest passing set when several packages break independently', async () => {
    const v = verifier((choice) => choice.a !== '3.0.0' && choice.b === undefined)
    const result = await findBestPassing(candidates, v.attempt)
    expect(result).toEqual({ ok: true, choice: { a: '2.0.0', c: '9.0.0' } })
  })

  it('ignores candidates without options', async () => {
    const v = verifier(() => true)
    const result = await findBestPassing([{ name: 'z', options: [] }, ...candidates], v.attempt)
    expect(result).toEqual({ ok: true, choice: { a: '3.0.0', b: '5.0.0', c: '9.0.0' } })
  })

  // Each attempt is a full verification run (minutes), so a repeat is pure waste.
  it.each([
    ['everything passes', () => true],
    ['nothing passes', () => false],
    ['one misfit', (choice: Choice) => choice.b !== '5.0.0'],
    ['independent breakages', (choice: Choice) => choice.a !== '3.0.0' && choice.b === undefined],
    ['only the floor passes', (choice: Choice) => Object.keys(choice).length === 0],
  ])('never tries the same combination twice (%s)', async (_, ok) => {
    for (const list of [candidates, [{ name: 'x', options: ['1.0.0'] }]]) {
      const v = verifier(ok)
      await findBestPassing(list, v.attempt)
      const keys = v.tried.map((choice) => JSON.stringify(Object.entries(choice).sort()))
      expect(new Set(keys).size).toBe(keys.length)
    }
  })

  it.each([
    ['one misfit', (choice: Choice) => choice.b !== '5.0.0'],
    ['independent breakages', (choice: Choice) => choice.a !== '3.0.0' && choice.b === undefined],
    ['only the floor passes', (choice: Choice) => Object.keys(choice).length === 0],
  ])('returns a combination that was verified and passed (%s)', async (_, ok) => {
    const v = verifier(ok)
    const result = await findBestPassing(candidates, v.attempt)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(v.tried).toContainEqual(result.choice)
    expect(ok(result.choice)).toBe(true)
  })

  it('known limitation: a pair that only works together is held back when two others break', async () => {
    // a@3 and c@9 need each other, b@5 and d@1 are each broken. The search does not try every
    // subset, so the pair stays at the floor; the report lists it as held back.
    const four: Candidate[] = [
      { name: 'a', options: ['3.0.0'] },
      { name: 'b', options: ['5.0.0'] },
      { name: 'c', options: ['9.0.0'] },
      { name: 'd', options: ['1.0.0'] },
    ]
    const v = verifier(
      (choice) =>
        choice.b === undefined &&
        choice.d === undefined &&
        (choice.a === '3.0.0') === (choice.c === '9.0.0'),
    )
    expect(await findBestPassing(four, v.attempt)).toEqual({ ok: true, choice: {} })
  })
})
