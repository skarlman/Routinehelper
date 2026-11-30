import { describe, expect, it } from 'vitest'
import deployHeaders from '../../deploy/headers?raw'
import { pagesMetaTags, parseHeaders, renderForPages } from './pages-headers'

const NOT_SENT_TODAY = [
  'Content-Security-Policy: frame-ancestors',
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'Permissions-Policy',
  'Cross-Origin-Opener-Policy',
  'Cross-Origin-Resource-Policy',
]

/** The real deploy/headers, read as raw text through Vite (no node imports under src/). */
const sourceText = () => deployHeaders

/** A minimal source with a CSP and nothing else, for the focused tests. */
const cspOnly = (policy: string) => ({ 'Content-Security-Policy': policy })

describe('parseHeaders', () => {
  it('reads "Name: value" lines', () => {
    expect(parseHeaders('Referrer-Policy: no-referrer\nX-Test: one: two\n')).toEqual({
      'Referrer-Policy': 'no-referrer',
      'X-Test': 'one: two',
    })
  })

  it('joins indented continuation lines to the value with one space', () => {
    const text =
      "Content-Security-Policy: default-src 'self';\n   img-src data:;\n\tobject-src 'none'\n"
    expect(parseHeaders(text)).toEqual({
      'Content-Security-Policy': "default-src 'self'; img-src data:; object-src 'none'",
    })
  })

  it('skips comments and blank lines', () => {
    expect(parseHeaders('# a comment\n\nA: one\n\n# another\nB: two\n')).toEqual({
      A: 'one',
      B: 'two',
    })
  })

  it('does not join an indented line after a comment to the header before it', () => {
    expect(() => parseHeaders('A: one\n# a comment\n  stray continuation\n')).toThrow()
  })

  it('throws on a line it cannot parse', () => {
    expect(() => parseHeaders('this line has no colon\n')).toThrow()
  })

  it('parses the real deploy/headers with a Content-Security-Policy and a Referrer-Policy', () => {
    const headers = parseHeaders(sourceText())
    expect(headers['Content-Security-Policy']).toContain("default-src 'self'")
    expect(headers['Referrer-Policy']).toBe('no-referrer')
  })
})

describe('renderForPages', () => {
  it('every header of the source is either in the output or on the not-sent list (122)', () => {
    const headers = parseHeaders(sourceText())
    const out = renderForPages(headers)
    const rendered = new Set<string>()
    if (out.csp !== '') rendered.add('Content-Security-Policy')
    if (out.referrer !== null) rendered.add('Referrer-Policy')
    const accounted = (name: string) =>
      rendered.has(name) || out.notSent.some((entry) => entry.split(':')[0] === name)
    const dropped = Object.keys(headers).filter((name) => !accounted(name))
    expect(dropped).toEqual([])
  })

  it('names exactly the headers GitHub Pages cannot send, in source order (122)', () => {
    expect(renderForPages(parseHeaders(sourceText())).notSent).toEqual(NOT_SENT_TODAY)
  })

  it('removes frame-ancestors from the CSP and lists it as not sent', () => {
    const out = renderForPages(
      cspOnly("default-src 'self'; frame-ancestors 'none'; object-src 'none'"),
    )
    expect(out.csp).not.toContain('frame-ancestors')
    expect(out.csp).toBe("default-src 'self'; object-src 'none'")
    expect(out.notSent).toContain('Content-Security-Policy: frame-ancestors')
  })

  it('keeps every other directive of the real CSP in order, joined with "; "', () => {
    const headers = parseHeaders(sourceText())
    const source = (headers['Content-Security-Policy'] ?? '')
      .split(';')
      .map((directive) => directive.trim())
      .filter((directive) => directive !== '' && !directive.startsWith('frame-ancestors'))
    expect(renderForPages(headers).csp.split('; ')).toEqual(source)
  })

  it('keeps the directives that make the policy strict', () => {
    const csp = renderForPages(parseHeaders(sourceText())).csp
    for (const directive of [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
    ]) {
      expect(csp.split('; ')).toContain(directive)
    }
  })

  it('does not list frame-ancestors as not sent when the source has none', () => {
    const out = renderForPages(cspOnly("default-src 'self'"))
    expect(out.notSent).not.toContain('Content-Security-Policy: frame-ancestors')
  })

  it('returns the referrer policy, or null when the source has none', () => {
    expect(
      renderForPages({ ...cspOnly("default-src 'self'"), 'Referrer-Policy': 'no-referrer' })
        .referrer,
    ).toBe('no-referrer')
    expect(renderForPages(cspOnly("default-src 'self'")).referrer).toBeNull()
  })

  it('throws for a header it does not know how to handle, naming it', () => {
    expect(() =>
      renderForPages({ ...cspOnly("default-src 'self'"), 'X-Brand-New-Header': 'on' }),
    ).toThrow(/X-Brand-New-Header/)
  })
})

describe('pagesMetaTags', () => {
  it('renders one CSP tag and one referrer tag, prepended to the head', () => {
    const tags = pagesMetaTags(
      parseHeaders(
        "Content-Security-Policy: default-src 'self'; frame-ancestors 'none'\nReferrer-Policy: no-referrer\n",
      ),
    )
    expect(tags).toEqual([
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'" },
        injectTo: 'head-prepend',
      },
      {
        tag: 'meta',
        attrs: { name: 'referrer', content: 'no-referrer' },
        injectTo: 'head-prepend',
      },
    ])
  })

  it('renders no referrer tag when there is no referrer policy', () => {
    const tags = pagesMetaTags(cspOnly("default-src 'self'"))
    expect(tags).toHaveLength(1)
    expect(tags[0]?.attrs['http-equiv']).toBe('Content-Security-Policy')
  })

  it('renders tags for the real deploy/headers whose CSP has no frame-ancestors', () => {
    const tags = pagesMetaTags(parseHeaders(sourceText()))
    const csp = tags.find((tag) => tag.attrs['http-equiv'] === 'Content-Security-Policy')
    expect(csp?.attrs['content']).toContain("default-src 'self'")
    expect(csp?.attrs['content']).not.toContain('frame-ancestors')
    expect(tags.some((tag) => tag.attrs['name'] === 'referrer')).toBe(true)
  })
})
