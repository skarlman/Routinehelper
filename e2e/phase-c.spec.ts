import { expect, test, type Page } from '@playwright/test'
import { completeWelcome, startAs, watchForProblems } from './helpers.ts'

test.use({ viewport: { width: 412, height: 915 } })

const settingsSection = (page: Page) => page.getByRole('region', { name: 'Inställningar' })

async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await expect(settingsSection(page)).toBeVisible()
}

async function openBackup(page: Page): Promise<void> {
  await settingsSection(page).getByText('Säkerhetskopia').click()
  await expect(settingsSection(page).getByRole('button', { name: 'Exportera' })).toBeVisible()
}

interface StoredStep {
  id: string
  [key: string]: unknown
}
type StoredRoutines = Record<string, unknown> & {
  morning: { steps: StoredStep[] }
  afternoon: { steps: StoredStep[] }
  evening: { steps: StoredStep[] }
}

/** Every stored person with their routines, as the page has them in localStorage. */
async function storedPeople(page: Page): Promise<{ name: string; data: StoredRoutines }[]> {
  return page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('rutin:v1:people') ?? '[]') as {
      id: string
      name: string
    }[]
    return list.map((person) => ({
      name: person.name,
      data: JSON.parse(
        localStorage.getItem(`rutin:v1:person:${person.id}`) ?? 'null',
      ) as StoredRoutines,
    }))
  })
}

function withoutIds(data: StoredRoutines): unknown {
  const strip = (steps: StoredStep[]) =>
    steps.map((step) => Object.fromEntries(Object.entries(step).filter(([key]) => key !== 'id')))
  return {
    ...data,
    morning: { ...data.morning, steps: strip(data.morning.steps) },
    afternoon: { ...data.afternoon, steps: strip(data.afternoon.steps) },
    evening: { ...data.evening, steps: strip(data.evening.steps) },
  }
}

test('an export imported for a second person gives both the same routines', async ({
  page,
}, testInfo) => {
  const problems = await watchForProblems(page)
  await startAs(page, 'Alex')

  // Make Alex's routines recognisable: the first morning step is off on Mondays.
  await openSettings(page)
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await page.getByRole('listitem').first().getByRole('button').first().click()
  const monday = page.getByRole('dialog').getByRole('button', { name: 'Måndag', exact: true })
  await monday.click()
  await expect(monday).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Klar', exact: true }).click()

  await openBackup(page)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    settingsSection(page).getByRole('button', { name: 'Exportera' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^rutiner-\d{4}-\d{2}-\d{2}\.json$/)
  const saved = testInfo.outputPath('export.json')
  await download.saveAs(saved)
  await expect(page.getByRole('status').filter({ hasText: 'Exporterat ✓' })).toBeVisible()

  await settingsSection(page).getByRole('button', { name: '+ Ny person' }).click()
  await completeWelcome(page, 'Sam')

  await openSettings(page)
  await openBackup(page)
  await settingsSection(page).locator('input[type="file"]').setInputFiles(saved)
  await settingsSection(page).getByRole('button', { name: 'Ja, byt ut' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Importerat ✓' })).toBeVisible()

  const [alex, sam] = await storedPeople(page)
  expect(alex?.name).toBe('Alex')
  expect(sam?.name).toBe('Sam')
  if (alex === undefined || sam === undefined) throw new Error('Both people should be stored')
  expect(alex.data.morning.steps[0]?.days).toEqual([false, true, true, true, true, true, true])
  expect(withoutIds(sam.data)).toEqual(withoutIds(alex.data))
  expect(await problems()).toEqual([])
})

test('a change made in another tab shows without a reload', async ({ page, context }) => {
  await startAs(page, 'Alex')
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.getByRole('main').getByText('Alex', { exact: true })).toBeVisible()

  await openSettings(other)
  await settingsSection(other).getByRole('textbox', { name: 'Namn' }).fill('Robin')

  await expect(page.getByRole('main').getByText('Robin', { exact: true })).toBeVisible()
  await expect(page.getByRole('main').getByText('Alex', { exact: true })).toHaveCount(0)
})

test('an unreadable stored routine is backed up, replaced by defaults and announced once', async ({
  page,
}) => {
  const problems = await watchForProblems(page)
  await startAs(page, 'Alex')
  await page.evaluate(() => {
    const [person] = JSON.parse(localStorage.getItem('rutin:v1:people') ?? '[]') as { id: string }[]
    localStorage.setItem(`rutin:v1:person:${person?.id ?? ''}`, '{broken')
  })

  await page.reload()

  const notice = page.getByRole('status').filter({ hasText: 'Något gick snett' })
  await expect(notice).toBeVisible()
  const backups = await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('rutin:backup:'))
      .map((key) => localStorage.getItem(key)),
  )
  expect(backups).toContain('{broken')

  await page.getByRole('button', { name: 'OK' }).click()
  await expect(notice).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('main')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Något gick snett' })).toHaveCount(0)
  expect(await problems()).toEqual([])
})
