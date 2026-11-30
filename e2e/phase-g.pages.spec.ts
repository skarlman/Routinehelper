import { expect, test } from '@playwright/test'
import { watchForProblems } from './helpers.ts'
import { setClock, startHere, waitForServiceWorker } from './release.ts'

// Runs only in project android-chrome-pages: under /Routinehelper/ with the CSP as a meta tag.

test.use({ viewport: { width: 412, height: 915 } })

test('the meta CSP enforces Trusted Types: an HTML sink assignment throws and is reported (126)', async ({
  page,
}) => {
  await startHere(page, 'Alex')

  const outcome = await page.evaluate(async () => {
    const violation = new Promise<{ disposition: string; effectiveDirective: string }>(
      (resolve) => {
        document.addEventListener(
          'securitypolicyviolation',
          (event) =>
            resolve({
              disposition: event.disposition,
              effectiveDirective: event.effectiveDirective,
            }),
          { once: true },
        )
      },
    )
    let threw = false
    try {
      document.createElement('div').innerHTML = '<b>x</b>'
    } catch {
      threw = true
    }
    const seen = await Promise.race([
      violation,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
    ])
    return { threw, seen }
  })

  expect(outcome.threw).toBe(true)
  expect(outcome.seen).toEqual({
    disposition: 'enforce',
    effectiveDirective: 'require-trusted-types-for',
  })
})

test('a normal walk under the subpath records no violations and the service worker becomes ready (126)', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startHere(page, 'Alex')
  await setClock(page, 'Måndag', '07:00')

  await page.getByRole('region', { name: 'Nu' }).getByRole('button', { name: 'Klart ✓' }).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await page.getByRole('listitem').first().getByRole('button').first().click()
  await expect(page.getByRole('dialog', { name: 'Ändra steg' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await waitForServiceWorker(page)
  const scriptUrl = await page.evaluate(
    async () => (await navigator.serviceWorker.ready).active?.scriptURL ?? null,
  )
  expect(scriptUrl).toMatch(/\/Routinehelper\/sw\.js$/)
  expect(await problems()).toEqual([])
})
