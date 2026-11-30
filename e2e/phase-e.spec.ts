import { expect, test } from '@playwright/test'
import { watchForProblems } from './helpers.ts'
import {
  expectInstallable,
  expectWorksOffline,
  readManifest,
  startHere,
  waitForServiceWorker,
  walkEveryScreen,
  watchRequests,
} from './release.ts'

// Normal project: the build is served by `vite preview` with the headers of deploy/headers.

test.use({ viewport: { width: 412, height: 915 } })

test('the same build also carries the CSP and referrer meta tags (122)', async ({ page }) => {
  const response = await page.goto('./')

  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'")
  const meta = await page.evaluate(() => ({
    csp:
      document
        .querySelector('meta[http-equiv="Content-Security-Policy"]')
        ?.getAttribute('content') ?? null,
    referrer: document.querySelector('meta[name="referrer"]')?.getAttribute('content') ?? null,
  }))
  expect(meta.csp).toContain("default-src 'self'")
  expect(meta.csp).not.toContain('frame-ancestors')
  expect(meta.referrer).toBe('no-referrer')
})

test('with the header and the meta CSP together the app has no console or CSP problems (125)', async ({
  page,
}) => {
  const problems = await watchForProblems(page)

  await startHere(page)
  await waitForServiceWorker(page)

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await problems()).toEqual([])
})

test('the manifest makes the app installable at the root and its icons answer (124)', async ({
  page,
}) => {
  await page.goto('./')

  expectInstallable(await readManifest(page), '/')
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1)
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1)
})

test('after one load the app starts offline and a step can be checked off (123)', async ({
  page,
}) => {
  await expectWorksOffline(page)
})

test('a walk through every screen sends no foreign request and reports no CSP or Trusted Types problem (125)', async ({
  page,
  baseURL,
}) => {
  if (baseURL === undefined) throw new Error('baseURL is not configured')
  const offenders = watchRequests(page, new URL(baseURL).origin)
  const problems = await watchForProblems(page)

  await walkEveryScreen(page)

  expect(offenders()).toEqual([])
  expect(await problems()).toEqual([])
})
