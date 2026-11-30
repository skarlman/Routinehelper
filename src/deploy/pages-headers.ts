/**
 * deploy/headers rendered for GitHub Pages, which serves static files without custom headers.
 * The CSP and the referrer policy become <meta> tags; what has no meta form is named, so that
 * nothing is dropped silently. deploy/headers stays the source of truth. Pure: the caller
 * reads the file (vite.config.ts at build time, the tests through a raw import).
 */

/** Parses the deploy/headers format: "Name: value" lines, indented lines continue the value
 * before them, "#" comments and blank lines end a header. */
export function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {}
  let current: string | undefined
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) {
      current = undefined
      continue
    }
    if (/^\s/.test(line) && current !== undefined) {
      headers[current] = `${headers[current] ?? ''} ${line.trim()}`
      continue
    }
    const colon = line.indexOf(':')
    if (/^\s/.test(line) || colon <= 0) {
      throw new Error(`deploy/headers: cannot parse line: ${line}`)
    }
    current = line.slice(0, colon).trim()
    // Two lines with one name would silently become the last one.
    if (current in headers) throw new Error(`deploy/headers: "${current}" appears twice`)
    headers[current] = line.slice(colon + 1).trim()
  }
  return headers
}

const CSP = 'Content-Security-Policy'
const REFERRER = 'Referrer-Policy'

/** CSP directives that browsers ignore (and complain about) in a meta tag. */
const NOT_IN_META = ['frame-ancestors', 'sandbox', 'report-uri', 'report-to']

/** CSP directives that work from a meta tag. Anything else is refused rather than guessed. */
const IN_META = [
  'default-src',
  'script-src',
  'script-src-elem',
  'script-src-attr',
  'style-src',
  'style-src-elem',
  'style-src-attr',
  'img-src',
  'font-src',
  'connect-src',
  'worker-src',
  'child-src',
  'frame-src',
  'manifest-src',
  'media-src',
  'object-src',
  'base-uri',
  'form-action',
  'upgrade-insecure-requests',
  'require-trusted-types-for',
  'trusted-types',
]

/** Headers with no meta form: GitHub Pages cannot deliver them. A report-only policy (none
 * today) cannot be set from a meta tag either. */
const CANNOT_SEND = [
  'Content-Security-Policy-Report-Only',
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'Permissions-Policy',
  'Cross-Origin-Opener-Policy',
  'Cross-Origin-Resource-Policy',
]

export interface PagesRender {
  /** The enforced policy for the meta tag. */
  csp: string
  referrer: string | null
  /** What is not delivered on GitHub Pages, in source order. */
  notSent: string[]
}

/** Throws for a header it does not know, so that one added later is a decision, not a loss. */
export function renderForPages(headers: Record<string, string>): PagesRender {
  const out: PagesRender = { csp: '', referrer: null, notSent: [] }
  for (const [name, value] of Object.entries(headers)) {
    if (name === CSP) {
      const directives = value
        .split(';')
        .map((directive) => directive.trim())
        .filter((directive) => directive !== '')
      const kept: string[] = []
      for (const directive of directives) {
        const directiveName = nameOf(directive)
        if (IN_META.includes(directiveName)) kept.push(directive)
        else if (NOT_IN_META.includes(directiveName)) out.notSent.push(`${CSP}: ${directiveName}`)
        else throw new Error(`deploy/headers: no rule for the directive "${directiveName}"`)
      }
      out.csp = kept.join('; ')
    } else if (name === REFERRER) {
      out.referrer = value
    } else if (CANNOT_SEND.includes(name)) {
      out.notSent.push(name)
    } else {
      throw new Error(`deploy/headers: no rule for "${name}" on GitHub Pages`)
    }
  }
  return out
}

function nameOf(directive: string): string {
  return (directive.split(/\s+/)[0] ?? '').toLowerCase()
}

export interface MetaTag {
  tag: 'meta'
  attrs: Record<string, string>
  injectTo: 'head-prepend'
}

/** The tags for index.html, before anything that loads. */
export function pagesMetaTags(headers: Record<string, string>): MetaTag[] {
  const { csp, referrer } = renderForPages(headers)
  // Never an empty policy: that would be no policy at all, and the build would still pass.
  if (csp === '') throw new Error('deploy/headers: no Content-Security-Policy to render')
  const tags: MetaTag[] = [
    { tag: 'meta', attrs: { 'http-equiv': CSP, content: csp }, injectTo: 'head-prepend' },
  ]
  if (referrer !== null) {
    tags.push({
      tag: 'meta',
      attrs: { name: 'referrer', content: referrer },
      injectTo: 'head-prepend',
    })
  }
  return tags
}
