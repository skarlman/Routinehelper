import { describe, expect, it } from 'vitest'

const NAMES = ['akvarell', 'skog', 'skymning'] as const

const REQUIRED_PROPERTIES = [
  '--background',
  '--foreground',
  '--card',
  '--card-foreground',
  '--primary',
  '--primary-foreground',
  '--secondary',
  '--secondary-foreground',
  '--muted',
  '--muted-foreground',
  '--accent',
  '--accent-foreground',
  '--destructive',
  '--border',
  '--input',
  '--ring',
  '--radius',
  '--color-timer',
  '--color-timer-track',
  '--font-sans',
]

const files: Record<string, string | undefined> = import.meta.glob<string>(
  ['./tokens.css', './directions/*.css'],
  { query: '?raw', import: 'default', eager: true },
)

/** CSS source with comments removed, failing clearly when the file does not exist. */
function readCss(relative: string): string {
  const source = files[relative]
  expect(source, `${relative} is missing`).toBeDefined()
  return (source ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
}

interface Oklch {
  text: string
  chroma: number
  hue: number
}

/** Every oklch(L C H ...) value in the source. */
function oklchValues(css: string): Oklch[] {
  const found: Oklch[] = []
  for (const match of css.matchAll(/oklch\(\s*([^\s)]+)\s+([^\s)]+)\s+([^\s)/]+)[^)]*\)/g)) {
    const chroma = Number.parseFloat(match[2] ?? '')
    const hue = Number.parseFloat(match[3] ?? '')
    found.push({ text: match[0], chroma, hue: ((hue % 360) + 360) % 360 })
  }
  return found
}

/** Red = chroma >= 0.05 with hue within 345..360 or 0..40 degrees. */
function isRed(value: Oklch): boolean {
  if (Number.isNaN(value.chroma) || Number.isNaN(value.hue)) return false
  return value.chroma >= 0.05 && (value.hue >= 345 || value.hue <= 40)
}

function redValues(css: string): string[] {
  return oklchValues(css)
    .filter(isRed)
    .map((value) => value.text)
}

function colourLiterals(css: string): string[] {
  return css.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g) ?? []
}

describe('the no-red checker itself', () => {
  it('flags a red oklch value', () => {
    expect(redValues('--x: oklch(0.6 0.2 25);')).toEqual(['oklch(0.6 0.2 25)'])
  })

  it('accepts a calm teal oklch value', () => {
    expect(redValues('--x: oklch(0.5 0.08 200);')).toEqual([])
  })
})

describe('direction token files', () => {
  for (const name of NAMES) {
    const file = `./directions/${name}.css`

    it(`${name}.css exists and is selected by [data-direction='${name}']`, () => {
      const css = readCss(file)
      expect(css).toMatch(new RegExp(`\\[data-direction=(['"])${name}\\1\\]`))
    })

    it(`${name}.css defines every required custom property`, () => {
      const css = readCss(file)
      const missing = REQUIRED_PROPERTIES.filter(
        (property) => !new RegExp(`(^|[\\s;{])${property}\\s*:`).test(css),
      )
      expect(missing).toEqual([])
    })
  }
})

describe('no red in any colour token (criterion 23)', () => {
  const files = ['./tokens.css', ...NAMES.map((name) => `./directions/${name}.css`)]

  for (const file of files) {
    it(`${file} has no red oklch colour`, () => {
      expect(redValues(readCss(file))).toEqual([])
    })

    it(`${file} uses no hex, rgb() or hsl() colour literals`, () => {
      expect(colourLiterals(readCss(file))).toEqual([])
    })
  }
})
