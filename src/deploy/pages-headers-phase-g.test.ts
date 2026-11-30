import { describe, expect, it } from 'vitest'
import deployHeaders from '../../deploy/headers?raw'
import { pagesMetaTags, parseHeaders, renderForPages } from './pages-headers'

// Criterion 75: Trusted Types is enforced (in the CSP), not report-only, and reaches the meta CSP.

const REQUIRE = "require-trusted-types-for 'script'"
const POLICY = 'trusted-types default'

const parsed = () => parseHeaders(deployHeaders)
const directives = (policy: string | undefined) =>
  (policy ?? '').split(';').map((directive) => directive.trim())

describe('Trusted Types enforcement in deploy/headers', () => {
  it('the enforced Content-Security-Policy requires trusted types for scripts', () => {
    expect(directives(parsed()['Content-Security-Policy'])).toContain(REQUIRE)
  })

  it('the enforced Content-Security-Policy names the default trusted-types policy', () => {
    expect(directives(parsed()['Content-Security-Policy'])).toContain(POLICY)
  })

  it('there is no report-only Content-Security-Policy header any more', () => {
    expect(Object.keys(parsed())).not.toContain('Content-Security-Policy-Report-Only')
  })

  it('the meta CSP for GitHub Pages carries both Trusted Types directives', () => {
    const meta = pagesMetaTags(parsed()).find(
      (tag) => tag.attrs['http-equiv'] === 'Content-Security-Policy',
    )
    expect(directives(meta?.attrs.content)).toEqual(expect.arrayContaining([REQUIRE, POLICY]))
  })

  it('nothing about a report-only policy is listed among what Pages cannot send', () => {
    expect(renderForPages(parsed()).notSent).not.toContain('Content-Security-Policy-Report-Only')
  })
})
