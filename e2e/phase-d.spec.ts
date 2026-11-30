import { expect, test, type Page } from '@playwright/test'
import { smallTargets, startAs, watchForProblems } from './helpers.ts'

test.use({ viewport: { width: 412, height: 915 } })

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

const dialog = (page: Page, name: 'Ändra steg' | 'Lägg till steg') =>
  page.getByRole('dialog', { name })
const tablist = (page: Page) => page.getByRole('tablist')
const nuRegion = (page: Page) => page.getByRole('region', { name: 'Nu' })
const celebration = (page: Page) =>
  page.getByRole('heading', { level: 2, name: 'Allt klart! Bra jobbat 🌟' })
/** The step rows of the editing list, in order (the settings lists come after them). */
const firstRow = (page: Page) => page.getByRole('listitem').first()

/** The first morning steps of the default routines. */
const FIRST = 'Upp ur sängen'
const SECOND = 'Gå på toaletten'

async function openEditing(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await expect(page.getByRole('button', { name: `Flytta ${FIRST}` })).toBeVisible()
}

async function dragHandle(page: Page, from: string, to: string): Promise<void> {
  const source = await page.getByRole('button', { name: `Flytta ${from}` }).boundingBox()
  const target = await page.getByRole('button', { name: `Flytta ${to}` }).boundingBox()
  if (source === null || target === null) throw new Error('Both handles must be on screen')
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2 + 8, {
    steps: 4,
  })
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2 + 12, {
    steps: 15,
  })
  await page.mouse.up()
}

// ---- tests -----------------------------------------------------------------------------

test('a suggestion can be added to a routine and is still there after a reload', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await openEditing(page)

  await page.getByRole('button', { name: '+ Lägg till' }).click()
  await expect(dialog(page, 'Lägg till steg')).toBeVisible()
  await expect(
    dialog(page, 'Lägg till steg').getByRole('button', { name: '✏️ Eget steg' }),
  ).toBeVisible()
  await dialog(page, 'Lägg till steg')
    .getByRole('button', { name: /Nyckel/ })
    .click()

  await expect(dialog(page, 'Lägg till steg')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Nyckel/ })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await expect(page.getByRole('button', { name: /^Nyckel/ })).toBeVisible()
  expect(await problems()).toEqual([])
})

test('a step can be dragged by its handle with the mouse and the order stays after a reload', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await openEditing(page)
  await expect(firstRow(page)).toContainText(FIRST)

  await dragHandle(page, FIRST, SECOND)

  await expect(firstRow(page)).toContainText(SECOND)
  await page.reload()
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await expect(firstRow(page)).toContainText(SECOND)
  expect(await problems()).toEqual([])
})

test('pressing the row, not the handle, still opens the sheet', async ({ page }) => {
  await startAs(page)
  await openEditing(page)

  await page.getByRole('button', { name: new RegExp(`^${FIRST}`) }).click()

  await expect(dialog(page, 'Ändra steg')).toBeVisible()
})

test('a step can be moved with the keyboard and the move is announced in Swedish', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await openEditing(page)
  const handle = page.getByRole('button', { name: `Flytta ${FIRST}` })
  await handle.focus()

  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('status').filter({ hasText: FIRST })).toContainText(/plats 2 av/)
  await page.keyboard.press('Space')

  await expect(firstRow(page)).toContainText(SECOND)
  await page.reload()
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await expect(firstRow(page)).toContainText(SECOND)
  expect(await problems()).toEqual([])
})

test('Escape puts a picked-up step back where it was', async ({ page }) => {
  await startAs(page)
  await openEditing(page)
  await page.getByRole('button', { name: `Flytta ${FIRST}` }).focus()

  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')

  await expect(firstRow(page)).toContainText(FIRST)
})

test('a removed step can be undone and comes back at its place', async ({ page }) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await openEditing(page)
  await page.getByRole('button', { name: new RegExp(`^${FIRST}`) }).click()

  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Ta bort', exact: true }).click()

  await expect(page.getByRole('button', { name: new RegExp(`^${FIRST}`) })).toHaveCount(0)
  const toast = page.getByRole('status').filter({ hasText: 'Borttaget' })
  await expect(toast).toBeVisible()
  await toast.getByRole('button', { name: 'Ångra' }).click()

  await expect(firstRow(page)).toContainText(FIRST)
  await expect(toast).toHaveCount(0)
  expect(await problems()).toEqual([])
})

test('the toast goes away by itself after a few seconds', async ({ page }) => {
  await startAs(page)
  await openEditing(page)
  await page.getByRole('button', { name: new RegExp(`^${FIRST}`) }).click()
  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Ta bort', exact: true }).click()
  const toast = page.getByRole('status').filter({ hasText: 'Borttaget' })
  await expect(toast).toBeVisible()

  await expect(toast).toHaveCount(0, { timeout: 9_000 })
})

test('"Bara idag" adds a step for today, through to the celebration, and it is gone tomorrow', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('heading', { level: 1, name: 'Morgon · Iväg 08:00' })).toBeVisible()

  await page.getByRole('button', { name: '+ Bara idag' }).click()
  await dialog(page, 'Lägg till steg').getByRole('button', { name: '✏️ Eget steg' }).click()
  const sheet = dialog(page, 'Ändra steg')
  await expect(sheet.getByRole('group', { name: 'Dagar' })).toHaveCount(0)
  await sheet.getByRole('textbox', { name: 'Text' }).fill('Rita klart')
  await sheet.getByRole('button', { name: 'Klar', exact: true }).click()

  const list = page.getByRole('checkbox', { name: /Rita klart/ })
  await expect(list).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Rita klart' })).toContainText(
    'bara idag',
  )

  // Check every step: the ten of the routine, then the temporary one on the Nu card.
  for (let done = 1; done <= 10; done += 1) {
    await nuRegion(page).getByRole('button', { name: 'Klart ✓' }).click()
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(done)
  }
  await expect(nuRegion(page)).toContainText('Rita klart')
  await expect(nuRegion(page)).toContainText('bara idag')
  await nuRegion(page).getByRole('button', { name: 'Klart ✓' }).click()
  await expect(celebration(page)).toBeVisible()

  // Another one during the celebration brings the Nu card back.
  await page.getByRole('button', { name: '+ Bara idag' }).click()
  await dialog(page, 'Lägg till steg').getByRole('button', { name: '✏️ Eget steg' }).click()
  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Klar', exact: true }).click()
  await expect(nuRegion(page)).toBeVisible()
  await expect(celebration(page)).toHaveCount(0)
  await page.reload()
  await expect(nuRegion(page)).toContainText('Nytt steg')

  await setClock(page, 'Tisdag', '07:00')
  await expect(page.getByText('Rita klart')).toHaveCount(0)
  await expect(page.getByText('Nytt steg')).toHaveCount(0)
  expect(await problems()).toEqual([])
})

test('a temporary step can be removed from the list and the removal undone', async ({ page }) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  await page.getByRole('button', { name: '+ Bara idag' }).click()
  await dialog(page, 'Lägg till steg').getByRole('button', { name: '✏️ Eget steg' }).click()
  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Klar', exact: true }).click()

  await page.getByRole('button', { name: 'Ta bort Nytt steg' }).click()
  await expect(page.getByRole('checkbox', { name: /Nytt steg/ })).toHaveCount(0)
  await page.getByRole('status').getByRole('button', { name: 'Ångra' }).click()

  await expect(page.getByRole('checkbox', { name: /Nytt steg/ })).toBeVisible()
})

test('the browser back button closes the sheet, then the editing screen, without changing the URL', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  const url = page.url()

  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('button', { name: new RegExp(`^${FIRST}`) }).click()
  await expect(dialog(page, 'Ändra steg')).toBeVisible()
  expect(page.url()).toBe(url)

  await page.goBack()
  await expect(dialog(page, 'Ändra steg')).toHaveCount(0)
  await expect(tablist(page)).toBeVisible()
  expect(page.url()).toBe(url)

  await page.goBack()
  await expect(tablist(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Morgon · Iväg 08:00' })).toBeVisible()
  expect(page.url()).toBe(url)
  expect(await problems()).toEqual([])
})

test('after a sheet was closed in the app, back closes the editing screen, not the sheet again', async ({
  page,
}) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('button', { name: new RegExp(`^${FIRST}`) }).click()
  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Klar', exact: true }).click()
  await expect(dialog(page, 'Ändra steg')).toHaveCount(0)

  await page.goBack()

  await expect(tablist(page)).toHaveCount(0)
  await expect(dialog(page, 'Ändra steg')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Morgon · Iväg 08:00' })).toBeVisible()
})

test('a reload with a sheet open starts in the Nu view', async ({ page }) => {
  await startAs(page)
  await setClock(page, 'Måndag', '07:00')
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await page.getByRole('button', { name: new RegExp(`^${FIRST}`) }).click()
  await expect(dialog(page, 'Ändra steg')).toBeVisible()

  await page.reload()

  await expect(tablist(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Morgon · Iväg 08:00' })).toBeVisible()
})

test('the sheets and the handles work under the production CSP with 48px targets', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page)
  await openEditing(page)
  expect(await smallTargets(page)).toEqual([])

  await page.getByRole('button', { name: new RegExp(`^${FIRST}`) }).click()
  await expect(dialog(page, 'Ändra steg')).toBeVisible()
  expect(await smallTargets(page)).toEqual([])
  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Klar', exact: true }).click()

  await page.getByRole('button', { name: '+ Lägg till' }).click()
  await expect(dialog(page, 'Lägg till steg')).toBeVisible()
  expect(await smallTargets(page)).toEqual([])
  await page.keyboard.press('Escape')

  await dragHandle(page, FIRST, SECOND)
  await expect(firstRow(page)).toContainText(SECOND)
  expect(await problems()).toEqual([])
})
