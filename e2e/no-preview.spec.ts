import { expect, test } from '@playwright/test'
import { completeWelcome, watchForProblems } from './helpers.ts'

// Runs only in project android-chrome-no-preview: a build made WITHOUT VITE_PREVIEW_PANEL.

test('the build without the preview flag has no preview panel, ignores stored preview state and ships none of its code', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await page.addInitScript(() => {
    localStorage.setItem('rutin:preview', JSON.stringify({ offsetMs: 0, direction: 'skog' }))
  })
  const scripts: { url: string; body: Promise<string> }[] = []
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') {
      scripts.push({ url: response.url(), body: response.text() })
    }
  })

  await page.goto('/')
  // The production app starts on the welcome screen; the stored preview state changes nothing.
  await expect(page.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-direction', 'akvarell')
  await completeWelcome(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Förhandsvisning' })).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-direction', 'akvarell')

  expect(scripts.length, 'script responses collected').toBeGreaterThan(0)
  for (const script of scripts) {
    expect(await script.body, script.url).not.toContain('Förhandsvisning')
  }
  expect(await problems()).toEqual([])
})
