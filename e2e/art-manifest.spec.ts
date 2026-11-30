import { readdirSync, statSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { ART } from '../src/art-manifest.ts'

// Criterion 70 needs the file system, which the app's tsconfig has no types for: it lives here.
// The names are checked in src/art-manifest.test.ts.

const ART_DIR = new URL('../public/art/', import.meta.url)
const MAX_BYTES = 2 * 1024 * 1024

test('the art in public/art/ weighs at most 2 MB together (114)', () => {
  const bytes = readdirSync(ART_DIR).reduce(
    (sum, name) => sum + statSync(new URL(name, ART_DIR)).size,
    0,
  )

  expect(bytes).toBeLessThanOrEqual(MAX_BYTES)
})

test('every listed file exists and every file is listed (114)', () => {
  const onDisk = readdirSync(ART_DIR).sort()

  expect([...ART]).toEqual(onDisk)
})
