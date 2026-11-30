import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { DATA_NOTICE_TEXT, SAVE_NOTICE_TEXT } from '../src/domain/copy.ts'
import { setTheme, smallTargets, startAs } from './helpers.ts'

test.use({ viewport: { width: 412, height: 915 } })

const THEMES = ['Akvarell', 'Skog', 'Skymning'] as const

// A notice is a status region with its text and an "OK" button; the pace row under the timer
// is a status region too, so the text tells them apart. The time-up message stands under a
// picture and has no emoji, so its words find it.
const TIME_UP_MORNING = /^Dags att gå$/
const notice = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text })

const nuRegion = (page: Page) => page.getByRole('region', { name: 'Nu' })
const dialog = (page: Page, name: 'Ändra steg' | 'Lägg till steg') =>
  page.getByRole('dialog', { name })

async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
  expect(await smallTargets(page), 'interactive elements under 48x48 px').toEqual([])
}

async function setClock(page: Page, weekday: string, time: string): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Förhandsvisning' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('combobox', { name: 'Veckodag' }).selectOption({ label: weekday })
  await page.getByLabel('Klockslag').fill(time)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
}

async function startMorning(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await startAs(page, 'Alex')
  await setTheme(page, theme)
  await setClock(page, 'Måndag', '07:00')
  await expect(nuRegion(page)).toBeVisible()
}

for (const theme of THEMES) {
  test.describe(`review follow-ups in ${theme} (126–128)`, () => {
    test('the time-up state replaces the timer with the calm message once the end time has passed', async ({
      page,
    }) => {
      await startMorning(page, theme)
      // While time remains the timer disc (an image with the remaining time) is shown.
      await expect(page.getByRole('main').getByRole('img').first()).toBeVisible()
      await expect(page.getByText(TIME_UP_MORNING)).toHaveCount(0)

      await setClock(page, 'Måndag', '08:10')

      await expect(page.getByText(TIME_UP_MORNING)).toBeVisible()
      await expect(page.locator('svg[role="img"]')).toHaveCount(0)
      await expect(nuRegion(page)).toBeVisible()
      await expectAccessible(page)
    })

    test('the one-time notice for unreadable stored data', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await page.evaluate(() => {
        const [person] = JSON.parse(localStorage.getItem('rutin:v1:people') ?? '[]') as {
          id: string
        }[]
        localStorage.setItem(`rutin:v1:person:${person?.id ?? ''}`, '{broken')
      })
      await page.reload()
      await expect(notice(page, DATA_NOTICE_TEXT)).toBeVisible()
      await expect(page.getByRole('button', { name: 'OK' })).toBeVisible()

      await expectAccessible(page)
    })

    test('the notice that storage cannot be written', async ({ page }) => {
      await page.addInitScript(() => {
        const real: unknown = Reflect.get(Storage.prototype, 'setItem')
        Storage.prototype.setItem = function (key: string, value: string) {
          if ((window as unknown as { failWrites?: boolean }).failWrites === true) {
            throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
          }
          Reflect.apply(real as (...args: string[]) => void, this, [key, value])
        }
      })
      await startMorning(page, theme)
      await page.evaluate(() => {
        Object.assign(window, { failWrites: true })
      })
      await nuRegion(page).getByRole('button', { name: 'Klart ✓' }).click()
      await expect(notice(page, SAVE_NOTICE_TEXT)).toBeVisible()
      await expect(page.getByRole('button', { name: 'OK' })).toBeVisible()

      await expectAccessible(page)
    })

    test('the "Ändra steg" sheet for a temporary step opened from the Nu view', async ({
      page,
    }) => {
      await startMorning(page, theme)
      await page.getByRole('button', { name: '+ Bara idag' }).click()
      await dialog(page, 'Lägg till steg').getByRole('button', { name: '✏️ Eget steg' }).click()
      const sheet = dialog(page, 'Ändra steg')
      await expect(sheet).toBeVisible()
      await sheet.getByRole('textbox', { name: 'Text' }).fill('Rita klart')

      await expectAccessible(page)
    })
  })
}

test('the first-start welcome screen has accessible markup and touch targets', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('textbox', { name: 'Vad heter du?' })).toBeVisible()

  await expectAccessible(page)
})

test('the served service worker has no importScripts and becomes activated under the header CSP', async ({
  page,
}) => {
  const response = await page.request.get('/sw.js')
  expect(response.ok()).toBe(true)
  expect(await response.text()).not.toContain('importScripts(')

  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.ready
          return registration.active?.state ?? null
        }),
      { timeout: 15_000 },
    )
    .toBe('activated')
})
