import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { completeWelcome, startAs, watchForProblems } from './helpers.ts'

test('the built app loads with no console errors or CSP violations', async ({ page }) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  expect(await problems()).toEqual([])
})

test('the CSP is live: injected styles are blocked and Trusted Types blocks sinks', async ({
  page,
}) => {
  // Guards the test above against false negatives: the watcher must see real violations.
  const problems = await watchForProblems(page)
  await startAs(page)
  await page.evaluate(() => {
    const style = document.createElement('style')
    style.textContent = 'body { background: rgb(1, 2, 3) }'
    document.head.append(style)
    try {
      document.createElement('div').innerHTML = '<b>untrusted</b>'
    } catch {
      // Enforced Trusted Types throws; the violation event is what the test looks at.
    }
  })
  await expect
    .poll(problems)
    .toEqual(
      expect.arrayContaining([
        expect.stringContaining('csp (enforce) style-src-elem'),
        expect.stringContaining('csp (enforce) require-trusted-types-for'),
      ]),
    )
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(background).not.toBe('rgb(1, 2, 3)')
})

test('the preview server sends the production security headers', async ({ request }) => {
  const response = await request.get('/')
  const headers = response.headers()
  const source = readFileSync('deploy/headers', 'utf8')
  expect(source).toContain('Content-Security-Policy:')
  expect(headers['content-security-policy']).toContain("default-src 'self'")
  expect(headers['content-security-policy']).toContain("script-src 'self'")
  expect(headers['content-security-policy']).toContain("require-trusted-types-for 'script'")
  expect(headers['content-security-policy-report-only']).toBeUndefined()
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('no-referrer')
})

test('the service worker registers and the app works offline', async ({ page, context }) => {
  await startAs(page)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const manifest = await page.request.get('/manifest.webmanifest')
  expect(await manifest.json()).toMatchObject({ lang: 'sv', display: 'standalone' })

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('main')).toBeVisible()
  await context.setOffline(false)
})

test('axe finds no accessibility violations on the welcome screen and on the first view', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeVisible()
  const welcome = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(welcome.violations).toEqual([])
  await completeWelcome(page)
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations).toEqual([])
})
