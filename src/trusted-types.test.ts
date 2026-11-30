import { describe, expect, it } from 'vitest'
import { isAllowedScriptUrl } from './trusted-types'

const origin = 'https://app.example'

describe('Trusted Types script URL policy', () => {
  it('allows the same-origin service worker', () => {
    expect(isAllowedScriptUrl('/sw.js', origin)).toBe(true)
    expect(isAllowedScriptUrl('https://app.example/sw.js', origin)).toBe(true)
  })

  it('rejects any other script URL', () => {
    expect(isAllowedScriptUrl('/assets/evil.js', origin)).toBe(false)
    expect(isAllowedScriptUrl('https://evil.example/sw.js', origin)).toBe(false)
    // eslint-disable-next-line no-script-url -- asserting that the policy rejects it
    expect(isAllowedScriptUrl('javascript:alert(1)', origin)).toBe(false)
    expect(isAllowedScriptUrl('data:text/javascript,alert(1)', origin)).toBe(false)
  })
})

describe('Trusted Types script URL policy under a base path (122)', () => {
  const base = '/rutinappen/'

  it('allows the service worker under the base path', () => {
    expect(isAllowedScriptUrl('/rutinappen/sw.js', origin, base)).toBe(true)
    expect(isAllowedScriptUrl('https://app.example/rutinappen/sw.js', origin, base)).toBe(true)
  })

  it('rejects the root service worker when a base path is set', () => {
    expect(isAllowedScriptUrl('/sw.js', origin, base)).toBe(false)
  })

  it('rejects other scripts under the base path', () => {
    expect(isAllowedScriptUrl('/rutinappen/assets/x.js', origin, base)).toBe(false)
    expect(isAllowedScriptUrl('/rutinappen/sub/sw.js', origin, base)).toBe(false)
  })

  it('rejects another origin with the right path', () => {
    expect(isAllowedScriptUrl('https://evil.example/rutinappen/sw.js', origin, base)).toBe(false)
  })

  it('rejects a path that only starts with the base name', () => {
    expect(isAllowedScriptUrl('/rutinappen-evil/sw.js', origin, base)).toBe(false)
  })

  it('still allows only /sw.js with the default base', () => {
    expect(isAllowedScriptUrl('/sw.js', origin, '/')).toBe(true)
    expect(isAllowedScriptUrl('/rutinappen/sw.js', origin, '/')).toBe(false)
  })
})
