import { expect, test, type Page } from '@playwright/test'
import { watchForProblems } from './helpers.ts'
import { setClock, startHere, waitForServiceWorker, watchRequests } from './release.ts'

// Normal project: the production build with the headers of deploy/headers (criteria 114–118).

test.use({ viewport: { width: 412, height: 915 } })

/** The art pictures on the page (decorative, so no role): source, size and whether they loaded. */
async function artPictures(page: Page) {
  return page.locator('img[src*="art/"]').evaluateAll((images) =>
    (images as HTMLImageElement[]).map((image) => ({
      src: image.getAttribute('src') ?? '',
      alt: image.getAttribute('alt'),
      width: image.getAttribute('width'),
      height: image.getAttribute('height'),
      loaded: image.complete && image.naturalWidth > 0,
    })),
  )
}

test('the welcome picture loads on the first screen (115)', async ({ page }) => {
  await page.goto('./')

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect
    .poll(async () => (await artPictures(page)).some((picture) => picture.src.includes('welcome')))
    .toBe(true)
  await expect
    .poll(async () => (await artPictures(page)).filter((picture) => !picture.loaded))
    .toEqual([])
})

test('a new person sees a step picture that loaded on the Nu card (116)', async ({ page }) => {
  await startHere(page)
  await setClock(page, 'Måndag', '07:00')

  const card = page.getByRole('region', { name: 'Nu' })
  await expect(card).toBeVisible()
  const picture = card.locator('img[src*="art/step-"]')
  await expect(picture).toHaveCount(1)
  await expect
    .poll(() => picture.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
})

test('every art picture has empty alt text and a fixed width and height (118)', async ({
  page,
}) => {
  await startHere(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('region', { name: 'Nu' })).toBeVisible()

  const pictures = await artPictures(page)

  expect(pictures.length).toBeGreaterThan(0)
  for (const picture of pictures) {
    expect(picture.alt, picture.src).toBe('')
    expect(picture.width, picture.src).toMatch(/^\d+$/)
    expect(picture.height, picture.src).toMatch(/^\d+$/)
  }
})

test('the art causes no console error, no CSP violation and no request off the origin (115, 125)', async ({
  page,
  baseURL,
}) => {
  if (baseURL === undefined) throw new Error('baseURL is not configured')
  const offenders = watchRequests(page, new URL(baseURL).origin)
  const problems = await watchForProblems(page)

  await startHere(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('region', { name: 'Nu' })).toBeVisible()
  await setClock(page, 'Måndag', '12:00')
  await expect(page.getByRole('main')).toBeVisible()

  expect(offenders()).toEqual([])
  expect(await problems()).toEqual([])
})

test('after the service worker is active the art is shown offline (118)', async ({ page }) => {
  await startHere(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(page.getByRole('region', { name: 'Nu' })).toBeVisible()
  await waitForServiceWorker(page)

  await page.context().setOffline(true)
  await page.reload()

  await expect(page.getByRole('region', { name: 'Nu' })).toBeVisible()
  await expect
    .poll(async () => {
      const pictures = await artPictures(page)
      return pictures.length > 0 && pictures.every((picture) => picture.loaded)
    })
    .toBe(true)
  await page.context().setOffline(false)
})
