import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { completeWelcome, setTheme, smallTargets, startAs, watchForProblems } from './helpers.ts'

test.use({ viewport: { width: 412, height: 915 } })

const THEME_CHOICES = [
  { label: 'Akvarell', value: 'akvarell' },
  { label: 'Skog', value: 'skog' },
  { label: 'Skymning', value: 'skymning' },
] as const

const settingsSection = (page: Page) => page.getByRole('region', { name: 'Inställningar' })
const personRow = (page: Page, name: string) =>
  settingsSection(page).getByRole('listitem').filter({ hasText: name })

async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await expect(settingsSection(page)).toBeVisible()
}

async function addPerson(page: Page, name: string): Promise<void> {
  await openSettings(page)
  await settingsSection(page).getByRole('button', { name: '+ Ny person' }).click()
  await completeWelcome(page, name)
}

async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
  expect(await smallTargets(page), 'interactive elements under 48x48 px').toEqual([])
}

/** The theme-color meta content and the computed --background token, as the page has them. */
async function themeColor(page: Page): Promise<{ meta: string | null; background: string }> {
  return page.evaluate(() => ({
    meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null,
    background: getComputedStyle(document.documentElement).getPropertyValue('--background').trim(),
  }))
}

// ---- (a) ---------------------------------------------------------------------------------

test('the first start goes from the welcome screen to a view that shows the name', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Välj en bild' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Avbryt' })).toHaveCount(0)

  await completeWelcome(page, 'Alex')

  await expect(page.getByRole('main').getByText('Alex', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Inställningar' })).toBeVisible()
})

test('the person is still there after a reload', async ({ page }) => {
  await startAs(page, 'Alex')

  await page.reload()

  await expect(page.getByRole('main').getByText('Alex', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Välkommen! 🌿' })).toHaveCount(0)
})

// ---- (b) ---------------------------------------------------------------------------------

test('a second person can be added, switched to and from, and removed', async ({ page }) => {
  await startAs(page, 'Alex')

  await addPerson(page, 'Sam')
  await expect(page.getByRole('main').getByText('Sam', { exact: true })).toBeVisible()

  await openSettings(page)
  await settingsSection(page).getByRole('button', { name: 'Alex', exact: true }).click()
  await expect(page.getByRole('main').getByText('Alex', { exact: true })).toBeVisible()

  await openSettings(page)
  await settingsSection(page).getByRole('button', { name: 'Sam', exact: true }).click()
  await expect(page.getByRole('main').getByText('Sam', { exact: true })).toBeVisible()

  await openSettings(page)
  await personRow(page, 'Alex')
    .getByRole('button', { name: /Ta bort/ })
    .click()
  await expect(page.getByText('Ta bort Alex? Rutinerna försvinner.')).toBeVisible()
  await settingsSection(page).getByRole('button', { name: 'Ja, ta bort' }).click()

  await expect(settingsSection(page).getByRole('button', { name: /Ta bort/ })).toHaveCount(0)
  await expect(settingsSection(page).getByRole('button', { name: 'Alex' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('main').getByText('Sam', { exact: true })).toBeVisible()
})

test('"Avbryt" on the new-person screen returns to the settings', async ({ page }) => {
  await startAs(page, 'Alex')
  await openSettings(page)
  await settingsSection(page).getByRole('button', { name: '+ Ny person' }).click()
  await expect(page.getByRole('button', { name: 'Avbryt' })).toBeVisible()

  await page.getByRole('button', { name: 'Avbryt' }).click()

  await expect(settingsSection(page)).toBeVisible()
  await expect(personRow(page, 'Alex')).toHaveCount(1)
  await expect(settingsSection(page).getByRole('listitem')).toHaveCount(1)
})

test('the name message does not move the rest of the welcome screen', async ({ page }) => {
  await page.goto('/')
  const field = page.getByRole('textbox', { name: 'Vad heter du?' })
  const pictures = page.getByRole('radiogroup', { name: 'Välj en bild' })
  // Measured from the field: focusing it may scroll the page.
  const gap = async () =>
    ((await pictures.boundingBox())?.y ?? 0) - ((await field.boundingBox())?.y ?? 0)
  const before = await gap()

  await page.getByRole('button', { name: 'Börja' }).click()

  await expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(await gap()).toBe(before)
})

// ---- (c) ---------------------------------------------------------------------------------

for (const theme of THEME_CHOICES) {
  test(`${theme.label}: the new-person screen passes axe and has 48px touch targets`, async ({
    page,
  }) => {
    await startAs(page, 'Alex')
    await setTheme(page, theme.label)
    await openSettings(page)
    await settingsSection(page).getByRole('button', { name: '+ Ny person' }).click()
    await expect(page.getByRole('heading', { level: 1, name: /Ny person/ })).toBeVisible()

    await expect(page.locator('html')).toHaveAttribute('data-direction', theme.value)
    await expectAccessible(page)
  })

  test(`${theme.label}: the settings section passes axe and has 48px touch targets`, async ({
    page,
  }) => {
    await startAs(page, 'Alex')
    await setTheme(page, theme.label)
    await openSettings(page)
    await settingsSection(page).scrollIntoViewIfNeeded()

    await expect(page.locator('html')).toHaveAttribute('data-direction', theme.value)
    await expectAccessible(page)
  })

  test(`${theme.label}: the first view of the person has data-direction ${theme.value} after a reload`, async ({
    page,
  }) => {
    await startAs(page, 'Alex')
    await setTheme(page, theme.label)

    await page.reload()

    await expect(page.getByRole('main')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-direction', theme.value)
  })
}

test('the theme-color meta follows the theme background and differs between Akvarell and Skymning', async ({
  page,
}) => {
  await startAs(page, 'Alex')
  const akvarell = await themeColor(page)

  await setTheme(page, 'Skymning')
  const skymning = await themeColor(page)

  expect(akvarell.background).not.toBe('')
  expect(akvarell.meta).toBe(akvarell.background)
  expect(skymning.meta).toBe(skymning.background)
  expect(skymning.meta).not.toBe(akvarell.meta)
})

// ---- (d) ---------------------------------------------------------------------------------

test.describe('at 360 x 800', () => {
  test.use({ viewport: { width: 360, height: 800 } })

  // 20 characters: the longest name the app accepts.
  const LONG_NAME = 'Alexandra Sam Alexis'

  test('a 20 character name stays on one line and the gear stays in view', async ({ page }) => {
    expect(LONG_NAME).toHaveLength(20)
    await startAs(page, LONG_NAME)

    const name = page.getByRole('main').getByText(LONG_NAME, { exact: true })
    await expect(name).toBeVisible()
    const lineHeight = await name.evaluate((element) => {
      const style = getComputedStyle(element)
      const parsed = Number.parseFloat(style.lineHeight)
      return Number.isNaN(parsed) ? Number.parseFloat(style.fontSize) * 1.5 : parsed
    })
    const nameBox = await name.boundingBox()
    expect(nameBox?.height ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(lineHeight + 1)

    const gear = await page.getByRole('button', { name: 'Inställningar' }).boundingBox()
    expect(gear).not.toBeNull()
    expect((gear?.x ?? 0) + (gear?.width ?? 0)).toBeLessThanOrEqual(360)
    expect(gear?.x ?? 0).toBeGreaterThanOrEqual(0)
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(360)
  })

  test('the name and the gear share one row', async ({ page }) => {
    await startAs(page, LONG_NAME)

    const name = await page.getByRole('main').getByText(LONG_NAME, { exact: true }).boundingBox()
    const gear = await page.getByRole('button', { name: 'Inställningar' }).boundingBox()
    const nameMiddle = (name?.y ?? 0) + (name?.height ?? 0) / 2
    expect(nameMiddle).toBeGreaterThanOrEqual(gear?.y ?? Number.POSITIVE_INFINITY)
    expect(nameMiddle).toBeLessThanOrEqual((gear?.y ?? 0) + (gear?.height ?? 0))
  })
})

// ---- (e) ---------------------------------------------------------------------------------

for (const theme of THEME_CHOICES) {
  test(`${theme.label}: a walk through people and settings has no console or CSP problems and no foreign requests`, async ({
    page,
    baseURL,
  }) => {
    if (baseURL === undefined) throw new Error('baseURL is not configured')
    const origin = new URL(baseURL).origin
    const foreign: string[] = []
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.protocol === 'data:' || url.protocol === 'blob:') return
      if (url.origin !== origin) foreign.push(request.url())
    })
    const problems = await watchForProblems(page)

    await startAs(page, 'Alex')
    await setTheme(page, theme.label)
    await addPerson(page, 'Sam')
    await openSettings(page)
    await settingsSection(page).getByRole('button', { name: 'Alex', exact: true }).click()
    await expect(page.getByRole('main').getByText('Alex', { exact: true })).toBeVisible()
    await openSettings(page)
    await personRow(page, 'Sam')
      .getByRole('button', { name: /Ta bort/ })
      .click()
    await settingsSection(page).getByRole('button', { name: 'Avbryt' }).click()
    await personRow(page, 'Sam')
      .getByRole('button', { name: /Ta bort/ })
      .click()
    await settingsSection(page).getByRole('button', { name: 'Ja, ta bort' }).click()
    await page.getByRole('button', { name: 'Tillbaka' }).click()
    await expect(page.getByRole('main').getByText('Alex', { exact: true })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    expect(await problems()).toEqual([])
    expect(foreign).toEqual([])
  })
}
