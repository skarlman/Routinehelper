import { expect, test } from '@playwright/test'
import { setClock, startHere } from './release.ts'

// Project android-chrome-pages: the art is addressed under the base path (115, 122).

test.use({ viewport: { width: 412, height: 915 } })

test('a step picture loads from the art folder under the subpath', async ({ page }) => {
  await startHere(page)
  await setClock(page, 'Måndag', '07:00')

  const picture = page
    .getByRole('region', { name: 'Nu' })
    .locator('img[src^="/Routinehelper/art/"]')
  await expect(picture).toHaveCount(1)
  await expect
    .poll(() => picture.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
})
