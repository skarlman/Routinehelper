import { expect, test, type Page } from '@playwright/test'
import { PACE_LABEL } from '../src/domain/copy.ts'
import { setTheme, startAs } from './helpers.ts'

// Criterion 99 on the small phone: with the pace row under the timer, "Klart ✓" is still on
// the first screen at 360×800 in every theme, also with the longest default step on the card.

test.use({ viewport: { width: 360, height: 800 } })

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

for (const theme of THEMES) {
  test(`${theme}: "Klart ✓" is on the first screen at 360×800 with the pace row showing (48)`, async ({
    page,
  }) => {
    await startAs(page)
    await setTheme(page, theme)
    await setClock(page, 'Måndag', '07:24')
    const done = page.getByRole('region', { name: 'Nu' }).getByRole('button', { name: 'Klart ✓' })
    // Every step in turn, down to the last one: none of them pushes the button off the screen.
    for (;;) {
      await expect(page.getByRole('status', { name: PACE_LABEL })).toBeVisible()
      await page.evaluate(() => {
        window.scrollTo(0, 0)
      })
      const box = await done.boundingBox()
      expect(box, 'the button has a box').not.toBeNull()
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(800)
      if ((await page.getByRole('checkbox', { checked: false }).count()) === 0) break
      await done.click()
    }
  })
}
