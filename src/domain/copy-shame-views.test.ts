import { describe, expect, it } from 'vitest'

// Criterion 77, views: no visible text in src/ui is shaming. Whole words only.
const FORBIDDEN = ['missat', 'sen', 'försenad', 'skynda', 'bråttom']

const sources = import.meta.glob<string>(['../ui/**/*.tsx', '!../ui/**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word !== '')
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1')
}

/** Text that can reach the screen or a screen reader: quoted strings, template strings and
 * JSX text. Identifiers, imports of code and comments are not included. */
export function literals(source: string): string[] {
  const code = stripComments(source)
  const quoted = code.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) ?? []
  const jsx = [...code.matchAll(/(?<![=-])>([^<>{}=|&;()]+)</g)].map((match) => match[1] ?? '')
  return [...quoted, ...jsx].filter((text) => text.trim() !== '')
}

function offenders(texts: string[]): string[] {
  return texts.filter((text) => words(text).some((word) => FORBIDDEN.includes(word)))
}

describe('shame-free copy in views (128)', () => {
  it('the literal matcher finds shaming words in strings, templates and JSX text', () => {
    const source = [
      "const a = 'Du har missat det'",
      'const b = "Försenad!"',
      'const c = `Sen igen ${x}`',
      'const d = <p>Sen igen</p>',
    ].join('\n')
    expect(offenders(literals(source))).toHaveLength(4)
  })

  it('the literal matcher finds the pressing words "skynda" and "bråttom" (47)', () => {
    const source = ["const a = 'Skynda dig'", 'const b = <p>Det är bråttom</p>'].join('\n')
    expect(offenders(literals(source))).toHaveLength(2)
  })

  it('the literal matcher ignores identifiers, comments, longer words and arrow functions', () => {
    const source = [
      '// missat sen försenad in a comment',
      '/* sen */',
      'const sent = senare + sedan',
      'const f = (a: number) => a < 3',
      "const g = 'senare, sedan'",
      'const h = <p>Snart</p>',
    ].join('\n')
    expect(offenders(literals(source))).toEqual([])
  })

  it('the scan covers the view sources and skips test files', () => {
    const files = Object.keys(sources)
    expect(files.length).toBeGreaterThan(20)
    expect(files.some((file) => file.endsWith('.test.tsx'))).toBe(false)
    expect(files.some((file) => file.endsWith('/nu/NuView.tsx'))).toBe(true)
    expect(literals(sources['../ui/ErrorBoundary.tsx'] ?? '').length).toBeGreaterThan(0)
  })

  it('no string or JSX text in src/ui contains missat, sen or försenad', () => {
    const found = Object.entries(sources).flatMap(([file, source]) =>
      offenders(literals(source)).map((text) => `${file}: ${text.trim()}`),
    )
    expect(found).toEqual([])
  })
})
