import { expect, test, type Page } from '@playwright/test'
import { startAs } from './helpers.ts'

// Findings of the phase G UI review: nothing may move under the child's finger or eyes.
test.use({ viewport: { width: 360, height: 800 } })

const nuRegion = (page: Page) => page.getByRole('region', { name: 'Nu' })
const doneButton = (page: Page) => nuRegion(page).getByRole('button', { name: 'Klart ✓' })

async function startMorning(page: Page): Promise<void> {
  await startAs(page, 'Alex')
  const toggle = page.getByRole('button', { name: 'Förhandsvisning' })
  await toggle.click()
  await page.getByRole('combobox', { name: 'Veckodag' }).selectOption({ label: 'Måndag' })
  await page.getByLabel('Klockslag').fill('07:00')
  await toggle.click()
  await expect(nuRegion(page)).toBeVisible()
}

test('the "done" button stays where it is from step to step, whatever the length of the text', async ({
  page,
}) => {
  await startMorning(page)
  const positions = new Set<number>()
  for (let guard = 0; guard < 30; guard += 1) {
    if ((await doneButton(page).count()) === 0) break
    // In the document, not the viewport: a click may scroll the page.
    positions.add(
      await doneButton(page).evaluate((button) =>
        Math.round(button.getBoundingClientRect().top + window.scrollY),
      ),
    )
    await doneButton(page).click()
  }

  await expect(nuRegion(page)).toHaveCount(0)
  expect([...positions]).toHaveLength(1)
})

test('the celebration text does not move when the confetti and the animation are over', async ({
  page,
}) => {
  await startMorning(page)
  for (let guard = 0; guard < 30; guard += 1) {
    if ((await doneButton(page).count()) === 0) break
    await doneButton(page).click()
  }
  const heading = page.getByRole('heading', { level: 2 }).first()
  await expect(heading).toBeVisible()
  await expect(page.locator('.confetti')).toHaveCount(1)
  const during = await heading.boundingBox()

  await expect(page.locator('.confetti')).toHaveCount(0)
  await expect(page.locator('video')).toHaveCount(0)
  const after = await heading.boundingBox()

  expect(after?.y).toBe(during?.y)
})
