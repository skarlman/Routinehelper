import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  fitLineText,
  PACE_LABEL,
  PACE_TEXT,
  TRANSPORT_FIELD,
  unfitDaysText,
  WAKE_FIELD,
} from '../src/domain/copy.ts'
import { setTheme, smallTargets, startAs, watchForProblems } from './helpers.ts'

// Pace and fit (criteria 40–49 and 88–95) in the production build with the production headers.
// The default routines give a Monday morning of 41 minutes: wake-up 06:50, walking 08:00 and
// ride 08:15. The first step ("Upp ur sängen") takes 2 minutes, so 39 minutes follow it.

test.use({ viewport: { width: 412, height: 915 } })

const THEMES = ['Akvarell', 'Skog', 'Skymning'] as const

async function setClock(page: Page, weekday: string, time: string): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Förhandsvisning' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('combobox', { name: 'Veckodag' }).selectOption({ label: weekday })
  await page.getByLabel('Klockslag').fill(time)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
}

async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
  expect(await smallTargets(page), 'interactive elements under 48x48 px').toEqual([])
}

/** The line without the emoji at its end: a picture may take the emoji's place. */
const withoutEmoji = (text: string) => text.replace(/\s*\p{Extended_Pictographic}️?$/u, '')

const nuRegion = (page: Page) => page.getByRole('region', { name: 'Nu' })
const paceRow = (page: Page) => page.getByRole('status', { name: PACE_LABEL })
const tider = (page: Page) => page.getByRole('group', { name: 'Tider' })
const monday = (page: Page) => tider(page).getByRole('group', { name: 'Måndag' })
const wakeField = (page: Page) => monday(page).getByLabel(WAKE_FIELD.label).first()
const walkField = (page: Page) => monday(page).getByLabel(TRANSPORT_FIELD.walk.label).first()
const tabNotice = (page: Page) =>
  page.getByRole('tabpanel').getByRole('button', { name: unfitDaysText([0]) })

async function openMorningTab(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await expect(tider(page)).toBeVisible()
}

async function heightOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('the element has no box')
  return box.height
}

// ---- Fit in editing (88, 90–95) -----------------------------------------------------------------

test('a wake-up time that does not fit shows the notice, and it goes when there is room (91, 92, 94)', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await openMorningTab(page)
  // The defaults fit: 41 minutes between 06:50 and 08:00, so no notice at the top of the tab.
  await expect(wakeField(page)).toHaveValue('06:50')
  await expect(tabNotice(page)).toHaveCount(0)
  await expect(monday(page).getByText(fitLineText(41, '07:19'))).toBeVisible()

  await wakeField(page).fill('07:30')

  // Only 30 minutes are left for 41 minutes of steps.
  await expect(walkField(page)).toHaveAccessibleDescription(/41/)
  await expect(walkField(page)).toHaveAccessibleDescription(/30/)
  await expect(monday(page).getByText(fitLineText(41, '07:19'))).toHaveCount(0)
  // The ride time at 08:15 still fits and keeps its quiet line.
  await expect(monday(page).getByText(fitLineText(41, '07:34'))).toBeVisible()
  await expect(tabNotice(page)).toBeVisible()
  expect(await problems()).toEqual([])

  await wakeField(page).fill('06:50')

  await expect(tabNotice(page)).toHaveCount(0)
  await expect(monday(page).getByText(fitLineText(41, '07:19'))).toBeVisible()
  expect(await problems()).toEqual([])
})

test('a later leaving time makes the notice go away as well (91, 92)', async ({ page }) => {
  await startAs(page)
  await openMorningTab(page)
  await wakeField(page).fill('07:30')
  await expect(tabNotice(page)).toBeVisible()

  await walkField(page).fill('09:00')

  await expect(tabNotice(page)).toHaveCount(0)
  await expect(monday(page).getByText(fitLineText(41, '08:19'))).toBeVisible()
})

test('pressing the notice at the top of the tab moves focus to "Tider" (92)', async ({ page }) => {
  await startAs(page)
  await openMorningTab(page)
  await wakeField(page).fill('07:30')

  await tabNotice(page).click()

  const focusIsInTider = await tider(page).evaluate((group) =>
    group.contains(document.activeElement),
  )
  expect(focusIsInTider).toBe(true)
})

test('a time that does not fit is still saved and survives a reload (93)', async ({ page }) => {
  await startAs(page)
  await openMorningTab(page)

  await wakeField(page).fill('07:30')
  await page.reload()
  await openMorningTab(page)

  await expect(wakeField(page)).toHaveValue('07:30')
})

test('the wake-up time is not shown in the Nu view (95)', async ({ page }) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')

  await expect(nuRegion(page)).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText('06:50')
})

// ---- Pace in the Nu view (40–46) ------------------------------------------------------------

test('a morning that turns tight shows the tight line and a check-off brings the on-track line back (41, 42)', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await setClock(page, 'Måndag', '07:10')
  await expect(paceRow(page)).toHaveCount(1)
  await expect(paceRow(page)).toContainText(withoutEmoji(PACE_TEXT.onTrack))
  const onTrackHeight = await heightOf(paceRow(page))

  // 36 minutes left and 39 minutes of steps after the first one.
  await setClock(page, 'Måndag', '07:24')

  await expect(paceRow(page)).toContainText(withoutEmoji(PACE_TEXT.tight))
  expect(await heightOf(paceRow(page))).toBeCloseTo(onTrackHeight, 0)

  await nuRegion(page).getByRole('button', { name: 'Klart ✓' }).click()

  await expect(paceRow(page)).toContainText(withoutEmoji(PACE_TEXT.onTrack))
  expect(await heightOf(paceRow(page))).toBeCloseTo(onTrackHeight, 0)
  expect(await problems()).toEqual([])
})

test('the pace row is under the timer text and above the Nu card (41)', async ({ page }) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:10')

  const row = await paceRow(page).boundingBox()
  const card = await nuRegion(page).boundingBox()
  const timer = await page.getByRole('img', { name: /min kvar/ }).boundingBox()
  if (row === null || card === null || timer === null) throw new Error('missing box')
  expect(row.y).toBeGreaterThanOrEqual(timer.y + timer.height - 1)
  expect(row.y + row.height).toBeLessThanOrEqual(card.y + 1)
})

test('there is no pace row once the end time has passed, when all is done or at rest (44)', async ({
  page,
}) => {
  await startAs(page)
  await setClock(page, 'Måndag', '08:10')
  await expect(nuRegion(page)).toBeVisible()
  await expect(paceRow(page)).toHaveCount(0)

  await setClock(page, 'Måndag', '12:00')
  await expect(nuRegion(page)).toHaveCount(0)
  await expect(paceRow(page)).toHaveCount(0)
})

test('the pace row stays one element while the state changes (45)', async ({ page }) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:10')
  const handle = await paceRow(page).elementHandle()

  await setClock(page, 'Måndag', '07:24')
  await expect(paceRow(page)).toContainText(withoutEmoji(PACE_TEXT.tight))

  expect(await handle.evaluate((element) => element.isConnected)).toBe(true)
})

// ---- Accessibility and touch targets (48) ---------------------------------------------------

for (const theme of THEMES) {
  test(`${theme}: the Nu view with the pace row, on track and tight, passes axe and has 48px touch targets`, async ({
    page,
  }) => {
    const problems = await watchForProblems(page)
    await startAs(page)
    await setTheme(page, theme)
    await setClock(page, 'Måndag', '07:10')
    await expect(paceRow(page)).toContainText(withoutEmoji(PACE_TEXT.onTrack))
    await expectAccessible(page)

    await setClock(page, 'Måndag', '07:24')
    await expect(paceRow(page)).toContainText(withoutEmoji(PACE_TEXT.tight))
    await expectAccessible(page)
    expect(await problems()).toEqual([])
  })

  test(`${theme}: the morning tab with the wake-up field and a notice passes axe and has 48px touch targets`, async ({
    page,
  }) => {
    const problems = await watchForProblems(page)
    await startAs(page)
    await setTheme(page, theme)
    await openMorningTab(page)
    await expect(wakeField(page)).toBeVisible()
    await expectAccessible(page)

    await wakeField(page).fill('07:30')
    await expect(tabNotice(page)).toBeVisible()
    await expectAccessible(page)
    expect(await problems()).toEqual([])
  })
}
