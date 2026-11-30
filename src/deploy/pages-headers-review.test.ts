import { describe, expect, it } from 'vitest'
import { pagesMetaTags, renderForPages } from './pages-headers'

const csp = (policy: string) => ({ 'Content-Security-Policy': policy })

describe('the meta CSP fails closed (64, review)', () => {
  it.each(['sandbox allow-scripts', 'report-uri /csp', 'report-to csp'])(
    'leaves "%s" out of the meta tag, where browsers ignore it, and lists it as not sent',
    (directive) => {
      const out = renderForPages(csp(`default-src 'self'; ${directive}`))

      expect(out.csp).toBe("default-src 'self'")
      expect(out.notSent).toEqual([`Content-Security-Policy: ${directive.split(' ')[0] ?? ''}`])
    },
  )

  it('throws for a directive it has no rule for, naming it', () => {
    expect(() => renderForPages(csp("default-src 'self'; brand-new-directive 'x'"))).toThrow(
      /brand-new-directive/,
    )
  })

  it('keeps the Trusted Types directives, which work from a meta tag', () => {
    const policy = "default-src 'self'; require-trusted-types-for 'script'; trusted-types default"

    expect(renderForPages(csp(policy)).csp).toBe(policy)
  })

  it('refuses to render tags without a policy', () => {
    expect(() => pagesMetaTags({ 'Referrer-Policy': 'no-referrer' })).toThrow()
    expect(() => pagesMetaTags(csp("frame-ancestors 'none'"))).toThrow()
  })
})

describe('deploy/headers is read strictly (64, review)', () => {
  it('refuses a header name that appears twice instead of keeping only the last', async () => {
    const { parseHeaders } = await import('./pages-headers')

    expect(() => parseHeaders('A: one\n\nA: two\n')).toThrow(/A/)
  })

  it('reads directive names without regard to case', () => {
    const out = renderForPages(csp("Default-Src 'self'; Frame-Ancestors 'none'"))

    expect(out.csp).toBe("Default-Src 'self'")
    expect(out.notSent).toEqual(['Content-Security-Policy: frame-ancestors'])
  })
})
