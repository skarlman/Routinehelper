import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { setTheme, smallTargets, startAs, watchForProblems } from './helpers.ts'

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

const heading = (page: Page) => page.getByRole('heading', { level: 1 })

test('the transport can be switched for today and the end time follows', async ({ page }) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(heading(page)).toHaveText('Morgon · Iväg 08:00')

  await page.getByRole('button', { name: 'Du går. Byt till skjuts' }).click()

  await expect(heading(page)).toHaveText('Morgon · Iväg 08:15')
  await expect(page.getByRole('button', { name: 'Skjuts. Byt till att gå' })).toBeVisible()

  await page.reload()
  await expect(heading(page)).toHaveText('Morgon · Iväg 08:15')
  expect(await problems()).toEqual([])
})

test('the Nu card says how long the step takes and when it should be done at the latest', async ({
  page,
}) => {
  await startAs(page)
  await setClock(page, 'Måndag', '06:30')
  const card = page.getByRole('region', { name: 'Nu' })

  await expect(card).toContainText(/min · klar senast 0\d:\d\d/)
  const before = (await card.textContent()) ?? ''
  const timer = page.getByText(/ kvar$/)
  const timerBefore = (await timer.textContent()) ?? ''

  // The finish time is counted from the end time, so it stays when the clock moves on.
  await setClock(page, 'Måndag', '06:33')
  await expect(timer).not.toHaveText(timerBefore)
  await expect(card).toHaveText(before)
})

test('a step that is switched off for today leaves the Nu view', async ({ page }) => {
  await startAs(page)
  await setClock(page, 'Måndag', '06:30')
  const nu = page.getByRole('region', { name: 'Nu' })
  // The card's paragraphs: emoji, step text, time.
  const first = (await nu.locator('p').nth(1).textContent()) ?? ''
  expect(first).not.toBe('')

  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('listitem').filter({ hasText: first }).getByRole('button').first().click()
  const sheet = page.getByRole('dialog', { name: 'Ändra steg' })
  await sheet.getByRole('button', { name: 'Måndag' }).click()
  await expect(sheet.getByRole('button', { name: 'Måndag' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await sheet.getByRole('button', { name: 'Klar', exact: true }).click()
  await page.getByRole('button', { name: 'Tillbaka' }).click()

  await expect(page.getByRole('main').getByText(first, { exact: true })).toHaveCount(0)
})

test('the sound switch works under the production CSP', async ({ page }) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await page.getByRole('button', { name: 'Inställningar' }).click()
  const sound = page.getByRole('switch', { name: 'Ljud' })
  await expect(sound).toBeChecked()

  await sound.click()
  await expect(sound).not.toBeChecked()
  await sound.click()
  await expect(sound).toBeChecked()

  await page.reload()
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await expect(page.getByRole('switch', { name: 'Ljud' })).toBeChecked()
  expect(await problems()).toEqual([])
})

for (const theme of THEMES) {
  test(`${theme}: the morning with transport passes axe and has 48px touch targets`, async ({
    page,
  }) => {
    await startAs(page)
    await setTheme(page, theme)
    await setClock(page, 'Måndag', '07:00')
    await expect(page.getByRole('button', { name: /Byt till skjuts/ })).toBeVisible()

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(await smallTargets(page)).toEqual([])
  })

  test(`${theme}: editing with weekdays, two morning times and the sound switch passes axe and has 48px touch targets`, async ({
    page,
  }) => {
    const problems = await watchForProblems(page)
    await startAs(page)
    await setTheme(page, theme)
    await page.getByRole('button', { name: 'Inställningar' }).click()
    await page.getByRole('tab', { name: 'Morgon' }).click()
    await page.getByRole('listitem').first().getByRole('button').first().click()
    await expect(page.getByRole('button', { name: 'Onsdag' })).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(await smallTargets(page)).toEqual([])

    await page.getByRole('button', { name: 'Klar', exact: true }).click()
    await expect(page.getByRole('radiogroup', { name: /Standard/ }).first()).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(await smallTargets(page)).toEqual([])
    expect(await problems()).toEqual([])
  })
}
