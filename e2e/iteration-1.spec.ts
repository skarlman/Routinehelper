import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { setTheme, smallTargets, startAs, watchForProblems } from './helpers.ts'

test.use({ viewport: { width: 412, height: 915 } })

const STEP_COUNT = 10
const THEME_CHOICES = [
  { label: 'Akvarell', value: 'akvarell' },
  { label: 'Skog', value: 'skog' },
  { label: 'Skymning', value: 'skymning' },
] as const

// ---- helpers ---------------------------------------------------------------------------

async function withPanel(page: Page, action: () => Promise<void>): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Förhandsvisning' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await action()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
}

async function setClock(page: Page, weekday: string, time: string): Promise<void> {
  await withPanel(page, async () => {
    await page.getByRole('combobox', { name: 'Veckodag' }).selectOption({ label: weekday })
    await page.getByLabel('Klockslag').fill(time)
  })
}

async function quickJump(page: Page, target: 'Morgon' | 'Eftermiddag' | 'Kväll' | 'Vila') {
  await withPanel(page, async () => {
    await page
      .getByRole('group', { name: 'Hoppa till' })
      .getByRole('button', { name: target })
      .click()
  })
}

async function checkAllSteps(page: Page): Promise<void> {
  const nowRegion = page.getByRole('region', { name: 'Nu' })
  for (let done = 1; done <= STEP_COUNT; done += 1) {
    await nowRegion.getByRole('button', { name: 'Klart ✓' }).click()
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(done)
  }
}

const celebration = (page: Page) =>
  page.getByRole('heading', { level: 2, name: 'Allt klart! Bra jobbat 🌟' })

// ---- (a) ---------------------------------------------------------------------------------

test('checking every step on Monday morning shows the celebration, also after a reload', async ({
  page,
}) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('heading', { level: 1, name: 'Morgon · Iväg 08:00' })).toBeVisible()

  await checkAllSteps(page)
  await expect(celebration(page)).toBeVisible()

  await page.reload()
  await expect(celebration(page)).toBeVisible()
})

// ---- (b) ---------------------------------------------------------------------------------

test('an edited step text and end time are shown in the Nu view after a reload', async ({
  page,
}) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('heading', { level: 1, name: 'Morgon · Iväg 08:00' })).toBeVisible()

  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('button', { name: /^Upp ur sängen/ }).click()
  await page.getByRole('textbox', { name: 'Text' }).fill('Hoppa upp')
  await page.getByRole('button', { name: 'Klar', exact: true }).click()
  // The morning has two times per weekday (phase B); the walking time is the default one.
  await page
    .getByRole('group', { name: 'Tider' })
    .getByRole('group', { name: 'Måndag' })
    .getByLabel(/Går själv/)
    .first()
    .fill('07:45')
  await page.getByRole('button', { name: 'Tillbaka' }).click()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:45' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Nu' })).toContainText('Hoppa upp')
})

// ---- (c) ---------------------------------------------------------------------------------

type ScreenName = 'Nu view' | 'celebration' | 'rest view' | 'editing screen'

async function showScreen(page: Page, screen: ScreenName): Promise<void> {
  if (screen === 'rest view') {
    await quickJump(page, 'Vila')
    await expect(page.getByRole('heading', { level: 1, name: 'God natt, Alex' })).toBeVisible()
    return
  }
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (screen === 'celebration') {
    await checkAllSteps(page)
    await expect(celebration(page)).toBeVisible()
  }
  if (screen === 'editing screen') {
    await page.getByRole('button', { name: 'Inställningar' }).click()
    await page.getByRole('button', { name: /^Upp ur sängen/ }).click()
    await expect(page.getByRole('dialog', { name: 'Ändra steg' })).toBeVisible()
  }
}

const SCREENS: ScreenName[] = ['Nu view', 'celebration', 'rest view', 'editing screen']

for (const direction of THEME_CHOICES) {
  for (const screen of SCREENS) {
    test(`${direction.label}: the ${screen} sets data-direction, passes axe and has 48px touch targets`, async ({
      page,
    }) => {
      await startAs(page)
      await setTheme(page, direction.label)
      await showScreen(page, screen)

      await expect(page.locator('html')).toHaveAttribute('data-direction', direction.value)

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual(
        [],
      )

      expect(await smallTargets(page), 'interactive elements under 48x48 px').toEqual([])
    })
  }
}

// ---- (d) ---------------------------------------------------------------------------------

for (const direction of THEME_CHOICES) {
  test(`${direction.label}: a walk through the app has no console or CSP problems and no foreign requests`, async ({
    page,
    baseURL,
  }) => {
    if (baseURL === undefined) throw new Error('baseURL is not configured')
    const origin = new URL(baseURL).origin
    const foreign: string[] = []
    const fonts: string[] = []
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.protocol === 'data:' || url.protocol === 'blob:') return
      if (url.origin !== origin) foreign.push(request.url())
    })
    page.on('response', (response) => {
      if (response.request().resourceType() === 'font') fonts.push(response.url())
    })
    const problems = await watchForProblems(page)

    await startAs(page)
    await setTheme(page, direction.label)
    await setClock(page, 'Måndag', '07:00')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.getByRole('checkbox').first().click()
    await page.getByRole('button', { name: 'Inställningar' }).click()
    await expect(page.getByRole('button', { name: 'Tillbaka' })).toBeVisible()
    await page.getByRole('button', { name: 'Tillbaka' }).click()
    await quickJump(page, 'Vila')
    await expect(page.getByText('Ingen rutin just nu')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    expect(await problems()).toEqual([])
    expect(foreign).toEqual([])
    expect(fonts.length, 'font requests').toBeGreaterThan(0)
    expect(fonts.every((url) => new URL(url).pathname.endsWith('.woff2'))).toBe(true)
    expect(fonts.every((url) => new URL(url).origin === origin)).toBe(true)
  })
}

// ---- (e) ---------------------------------------------------------------------------------

test('the timer colour is the same at 59 minutes and at 1 minute remaining', async ({ page }) => {
  const fills = async (minutesLabel: RegExp): Promise<string[]> => {
    const timer = page.getByRole('img', { name: minutesLabel })
    await expect(timer).toBeVisible()
    return timer.evaluate((element) =>
      [...element.querySelectorAll('path, circle')].map((shape) => getComputedStyle(shape).fill),
    )
  }
  await startAs(page)
  await setClock(page, 'Måndag', '07:01') // end time 08:00: 59 minutes remain
  const at59 = await fills(/59 min kvar/)
  await setClock(page, 'Måndag', '07:59') // 1 minute remains
  const at1 = await fills(/1 min kvar/)

  expect(at59.length, 'coloured shapes inside the timer').toBeGreaterThan(0)
  expect(at1).toEqual(at59)
})
