import { expect, test } from '@playwright/test'
import { watchForProblems } from './helpers.ts'
import {
  expectInstallable,
  expectWorksOffline,
  readManifest,
  setClock,
  startHere,
  waitForServiceWorker,
  walkEveryScreen,
  watchRequests,
} from './release.ts'

// Runs only in project android-chrome-pages: the build made with VITE_BASE=/Routinehelper/,
// served under /Routinehelper/ WITHOUT any security headers, the way GitHub Pages will.

const BASE = '/Routinehelper/'

test.use({ viewport: { width: 412, height: 915 } })

test('the pages server sends no CSP header, and the document carries the CSP and referrer meta tags (122)', async ({
  page,
}) => {
  const response = await page.goto('./')

  const headers = response?.headers() ?? {}
  expect(headers['content-security-policy']).toBeUndefined()
  expect(headers['content-security-policy-report-only']).toBeUndefined()
  const meta = await page.evaluate(() => {
    const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')
    const firstScript = document.head.querySelector('script')
    return {
      csp: csp?.getAttribute('content') ?? null,
      // A meta CSP only governs what comes after it.
      cspBeforeScripts:
        csp !== null &&
        (firstScript === null ||
          Boolean(csp.compareDocumentPosition(firstScript) & Node.DOCUMENT_POSITION_FOLLOWING)),
      referrer: document.querySelector('meta[name="referrer"]')?.getAttribute('content') ?? null,
    }
  })
  expect(meta.csp).toContain("default-src 'self'")
  expect(meta.csp).not.toContain('frame-ancestors')
  expect(meta.cspBeforeScripts).toBe(true)
  expect(meta.referrer).toBe('no-referrer')
})

test('the app starts under the subpath with no console errors and no CSP violations (125)', async ({
  page,
}) => {
  const problems = await watchForProblems(page)

  await startHere(page)
  await waitForServiceWorker(page)

  expect(new URL(page.url()).pathname).toBe(BASE)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await problems()).toEqual([])
})

test('the meta CSP alone blocks an injected style (125)', async ({ page }) => {
  const problems = await watchForProblems(page)
  await startHere(page)

  await page.evaluate(() => {
    const style = document.createElement('style')
    style.textContent = 'body { background: rgb(1, 2, 3) }'
    document.head.append(style)
  })

  await expect
    .poll(problems)
    .toEqual(expect.arrayContaining([expect.stringContaining('csp (enforce) style-src-elem')]))
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(background).not.toBe('rgb(1, 2, 3)')
})

test('the service worker controls the page with a scope under the base path (124)', async ({
  page,
}) => {
  await startHere(page)

  await waitForServiceWorker(page)

  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(new URL(scope).pathname).toBe(BASE)
})

test('the manifest under the subpath makes the app installable and its icons answer (124)', async ({
  page,
}) => {
  await page.goto('./')

  expectInstallable(await readManifest(page), BASE)
})

test('after one load the app starts offline and a step can be checked off (123)', async ({
  page,
}) => {
  await expectWorksOffline(page)
})

test('a walk through every screen sends no request outside the origin or the base path (125)', async ({
  page,
  baseURL,
}) => {
  if (baseURL === undefined) throw new Error('baseURL is not configured')
  const offenders = watchRequests(page, new URL(baseURL).origin, BASE)
  const problems = await watchForProblems(page)

  await walkEveryScreen(page)

  expect(offenders()).toEqual([])
  expect(await problems()).toEqual([])
})

test('Chromium honours Trusted Types required by a meta tag (open question 4)', async ({
  page,
  baseURL,
}) => {
  // May already pass: it checks the browser, not the app.
  if (baseURL === undefined) throw new Error('baseURL is not configured')
  const probe = new URL('tt-probe.html', baseURL).href
  await page.route(probe, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="require-trusted-types-for 'script'"><title>probe</title></head><body></body></html>`,
    }),
  )

  await page.goto(probe)

  const error = await page.evaluate(() => {
    try {
      document.createElement('div').innerHTML = '<b>x</b>'
      return null
    } catch (thrown) {
      return thrown instanceof TypeError ? 'TypeError' : String(thrown)
    }
  })
  expect(error).toBe('TypeError')
})

test('the clock can be moved on the pages build, so the walk above is real', async ({ page }) => {
  // Guards the build flags: VITE_PREVIEW_PANEL=1 must be set for dist-pages.
  await startHere(page)

  await setClock(page, 'Måndag', '07:00')

  await expect(page.getByRole('region', { name: 'Nu' })).toBeVisible()
})
