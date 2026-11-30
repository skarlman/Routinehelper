import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { completeWelcome, setTheme, smallTargets, startAs, watchForProblems } from './helpers.ts'

test.use({ viewport: { width: 412, height: 915 } })

const THEMES = ['Akvarell', 'Skog', 'Skymning'] as const

const settingsSection = (page: Page) => page.getByRole('region', { name: 'Inställningar' })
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

async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await expect(settingsSection(page)).toBeVisible()
}

async function openBackup(page: Page): Promise<void> {
  await settingsSection(page).getByText('Säkerhetskopia').click()
  await expect(settingsSection(page).getByRole('button', { name: 'Exportera' })).toBeVisible()
}

/** Starts as Alex in the given theme, on a Monday at 07:00 (the morning is open). */
async function startMorning(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await startAs(page, 'Alex')
  await setTheme(page, theme)
  await setClock(page, 'Måndag', '07:00')
  await expect(nuRegion(page)).toBeVisible()
}

// ---- Criterion 75: Trusted Types are enforced -------------------------------------------

test('assigning a string to an HTML sink throws and is reported as an enforced Trusted Types violation (126)', async ({
  page,
}) => {
  await startAs(page, 'Alex')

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

test('a normal walk records no violations and the service worker still becomes ready under enforcement (126)', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page, 'Alex')
  await setClock(page, 'Måndag', '07:00')

  await nuRegion(page).getByRole('button', { name: 'Klart ✓' }).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await openSettings(page)
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await page.getByRole('listitem').first().getByRole('button').first().click()
  await expect(dialog(page, 'Ändra steg')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const registration = await page.evaluate(async () => {
    const ready = await navigator.serviceWorker.ready
    return ready.active?.scriptURL ?? null
  })
  expect(registration).toMatch(/\/sw\.js$/)
  expect(await problems()).toEqual([])
})

// ---- Criterion 76: axe and touch targets on every screen and sheet, in all themes -------

for (const theme of THEMES) {
  test.describe(`accessibility in ${theme} (127)`, () => {
    test('the "Ändra steg" sheet open in editing', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await openSettings(page)
      await page.getByRole('tab', { name: 'Morgon' }).click()
      await page.getByRole('listitem').first().getByRole('button').first().click()
      await expect(dialog(page, 'Ändra steg')).toBeVisible()

      await expectAccessible(page)
    })

    test('the "Lägg till steg" sheet open in editing (suggestions grid)', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await openSettings(page)
      await page.getByRole('button', { name: '+ Lägg till' }).click()
      await expect(dialog(page, 'Lägg till steg')).toBeVisible()

      await expectAccessible(page)
    })

    test('the "+ Bara idag" sheet open from the Nu view', async ({ page }) => {
      await startMorning(page, theme)
      await page.getByRole('button', { name: '+ Bara idag' }).click()
      await expect(dialog(page, 'Lägg till steg')).toBeVisible()

      await expectAccessible(page)
    })

    test('the Nu view with a temporary step in the list', async ({ page }) => {
      await startMorning(page, theme)
      await page.getByRole('button', { name: '+ Bara idag' }).click()
      await dialog(page, 'Lägg till steg').getByRole('button', { name: '✏️ Eget steg' }).click()
      await dialog(page, 'Ändra steg').getByRole('textbox', { name: 'Text' }).fill('Rita klart')
      await dialog(page, 'Ändra steg').getByRole('button', { name: 'Klar', exact: true }).click()
      await expect(page.getByRole('checkbox', { name: /Rita klart/ })).toBeVisible()

      await expectAccessible(page)
    })

    test('the toast showing after a step is removed in editing', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await openSettings(page)
      await page.getByRole('tab', { name: 'Morgon' }).click()
      await page.getByRole('listitem').first().getByRole('button').first().click()
      await dialog(page, 'Ändra steg').getByRole('button', { name: 'Ta bort', exact: true }).click()
      const toast = page.getByRole('status').filter({ hasText: 'Borttaget' })
      await expect(toast).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)

      await expectAccessible(page)
    })

    test('the celebration when every step is checked', async ({ page }) => {
      await startMorning(page, theme)
      const celebration = page.getByRole('heading', { level: 2 }).filter({ hasNot: nuRegion(page) })
      for (let guard = 0; guard < 30; guard += 1) {
        const done = nuRegion(page).getByRole('button', { name: 'Klart ✓' })
        if ((await done.count()) === 0) break
        await done.click()
      }
      await expect(nuRegion(page)).toHaveCount(0)
      await expect(celebration.first()).toBeVisible()

      await expectAccessible(page)
    })

    test('the rest view when no window is open', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await setClock(page, 'Måndag', '12:00')
      await expect(nuRegion(page)).toHaveCount(0)
      await expect(page.getByRole('heading', { level: 1, name: /Alex/ })).toBeVisible()

      await expectAccessible(page)
    })

    test('the time-up state after the end time has passed', async ({ page }) => {
      await startMorning(page, theme)
      await setClock(page, 'Måndag', '08:10')
      await expect(nuRegion(page)).toBeVisible()

      await expectAccessible(page)
    })

    test('an empty routine tab in editing', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await openSettings(page)
      await page.getByRole('tab', { name: 'Kväll' }).click()
      const items = page.getByRole('tabpanel').getByRole('listitem')
      for (let guard = 0; guard < 30 && (await items.count()) > 0; guard += 1) {
        await items.first().getByRole('button').first().click()
        await dialog(page, 'Ändra steg')
          .getByRole('button', { name: 'Ta bort', exact: true })
          .click()
        await expect(page.getByRole('dialog')).toHaveCount(0)
      }
      await expect(items).toHaveCount(0)
      await expect(page.getByRole('button', { name: '+ Lägg till' })).toBeVisible()

      await expectAccessible(page)
    })

    test('the import confirmation after choosing a valid file', async ({ page }, testInfo) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await openSettings(page)
      await openBackup(page)
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        settingsSection(page).getByRole('button', { name: 'Exportera' }).click(),
      ])
      const saved = testInfo.outputPath('export.json')
      await download.saveAs(saved)
      await settingsSection(page).locator('input[type="file"]').setInputFiles(saved)
      await expect(settingsSection(page).getByRole('button', { name: 'Ja, byt ut' })).toBeVisible()

      await expectAccessible(page)
    })

    test('the import problem message after choosing an unreadable file', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await openSettings(page)
      await openBackup(page)
      await settingsSection(page)
        .locator('input[type="file"]')
        .setInputFiles({
          name: 'broken.json',
          mimeType: 'application/json',
          buffer: Buffer.from('this is not json'),
        })
      await expect(settingsSection(page).getByRole('alert')).toBeVisible()

      await expectAccessible(page)
    })

    test('the settings with two people', async ({ page }) => {
      await startAs(page, 'Alex')
      await setTheme(page, theme)
      await openSettings(page)
      await settingsSection(page).getByRole('button', { name: '+ Ny person' }).click()
      await completeWelcome(page, 'Sam')
      await openSettings(page)
      await expect(
        settingsSection(page).getByRole('button', { name: 'Alex', exact: true }),
      ).toBeVisible()
      await expect(
        settingsSection(page).getByRole('button', { name: 'Sam', exact: true }),
      ).toBeVisible()

      await expectAccessible(page)
    })
  })
}
