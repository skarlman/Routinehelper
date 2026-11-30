import { expect, test, type Page } from '@playwright/test'
import { watchForProblems } from './helpers.ts'
import { setClock, startHere, waitForServiceWorker } from './release.ts'

// Review findings for phase F: the celebration video in a real browser under the production
// CSP, online and from the service worker's cache.

test.use({ viewport: { width: 412, height: 915 } })

/** Checks off the steps on the Nu card until the celebration replaces it. */
async function finishRoutine(page: Page) {
  const card = page.getByRole('region', { name: 'Nu' })
  await expect(card).toBeVisible()
  for (let step = 0; step < 40 && (await card.count()) > 0; step += 1) {
    await card.getByRole('button').click()
  }
  await expect(card).toHaveCount(0)
}

async function expectVideoThenStill(page: Page) {
  const video = page.locator('video[src*="art/celebrate-"]')
  await expect(video).toHaveCount(1)
  await expect.poll(() => video.evaluate((el) => (el as HTMLVideoElement).muted)).toBe(true)
  // It plays by itself and then gives way to the still.
  const still = page.locator('img[src*="art/celebrate-"]')
  await expect(still).toHaveCount(1, { timeout: 10_000 })
  await expect(video).toHaveCount(0)
  await expect
    .poll(() => still.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
}

test('the celebration video plays once and becomes the still (117)', async ({ page }) => {
  const problems = await watchForProblems(page)
  await startHere(page)
  await setClock(page, 'Måndag', '07:00')

  await finishRoutine(page)

  await expectVideoThenStill(page)
  expect(await problems()).toEqual([])
})

test('the celebration video also plays offline, from the precache (117, 118)', async ({ page }) => {
  await startHere(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('region', { name: 'Nu' })).toBeVisible()
  await waitForServiceWorker(page)
  await page.context().setOffline(true)

  await finishRoutine(page)

  await expectVideoThenStill(page)
  await page.context().setOffline(false)
})
