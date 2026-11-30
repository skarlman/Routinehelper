import { expect, test } from '@playwright/test'
import { startHere, waitForServiceWorker } from './release.ts'

// Findings of the phase E code review. This file exists twice with the same content: once for
// the build with the production headers, once for the build served like GitHub Pages.

test('a new build takes over without a prompt: the service worker skips waiting and claims the page (124)', async ({
  page,
}) => {
  await startHere(page)
  await waitForServiceWorker(page)
  const worker = await page.request.get('./sw.js')
  const source = await worker.text()

  expect(source).toContain('skipWaiting')
  // Workbox's clientsClaim(), or what it becomes when the runtime is inlined into sw.js.
  expect(source).toMatch(/clientsClaim|clients\.claim\(/)
})

test('offline, an address with a query string still starts the app (123)', async ({ page }) => {
  await startHere(page)
  await waitForServiceWorker(page)

  await page.context().setOffline(true)
  await page.goto('./?source=pwa')

  await expect(page.getByRole('main')).toBeVisible()
  await page.context().setOffline(false)
})

test('the character encoding is declared within the first 1024 bytes, after the CSP meta tag (122)', async ({
  page,
}) => {
  const response = await page.request.get('./')
  const html = await response.text()
  const charset = Buffer.byteLength(html.slice(0, html.toLowerCase().indexOf('<meta charset')))

  expect(html.toLowerCase()).toContain('<meta charset')
  expect(charset).toBeLessThan(1024 - 24)
})
