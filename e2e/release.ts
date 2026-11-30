import { expect, type Page } from '@playwright/test'
import { completeWelcome } from './helpers.ts'

// Shared by e2e/pages.spec.ts (served under /Routinehelper/, no headers) and e2e/phase-e.spec.ts
// (served at /, production headers). Navigation is relative (`./`) so that the baseURL's
// subpath is kept; helpers.ts `startAs` uses `goto('/')`, which would leave it.

const STEP_COUNT = 10

/** Opens the app on a clean phone (relative to baseURL) and starts as a new person. */
export async function startHere(page: Page, name = 'Alex'): Promise<void> {
  await page.goto('./')
  await completeWelcome(page, name)
}

async function withPanel(page: Page, action: () => Promise<void>): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Förhandsvisning' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await action()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
}

export async function setClock(page: Page, weekday: string, time: string): Promise<void> {
  await withPanel(page, async () => {
    await page.getByRole('combobox', { name: 'Veckodag' }).selectOption({ label: weekday })
    await page.getByLabel('Klockslag').fill(time)
  })
}

async function quickJump(page: Page, target: 'Morgon' | 'Vila'): Promise<void> {
  await withPanel(page, async () => {
    await page
      .getByRole('group', { name: 'Hoppa till' })
      .getByRole('button', { name: target })
      .click()
  })
}

const nuRegion = (page: Page) => page.getByRole('region', { name: 'Nu' })
const settingsSection = (page: Page) => page.getByRole('region', { name: 'Inställningar' })
const dialog = (page: Page, name: 'Ändra steg' | 'Lägg till steg') =>
  page.getByRole('dialog', { name })

/** Waits until the service worker is active and controls the page (the shell is precached). */
export async function waitForServiceWorker(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
}

/** Every request made by the page or its service worker that leaves the origin or the scope. */
export function watchRequests(page: Page, origin: string, pathPrefix = '/'): () => string[] {
  const offenders: string[] = []
  page.context().on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol === 'data:' || url.protocol === 'blob:') return
    if (url.origin !== origin || !url.pathname.startsWith(pathPrefix)) offenders.push(request.url())
  })
  return () => offenders
}

export interface ManifestFacts {
  manifestUrl: string
  startUrlPath: string
  scopePath: string
  display: string
  orientation: string
  name: string
  icons: { src: string; sizes: string; purpose?: string }[]
  iconStatuses: { url: string; status: number }[]
}

/** Follows <link rel="manifest"> and fetches the manifest and every icon it names. */
export async function readManifest(page: Page): Promise<ManifestFacts> {
  const manifestUrl = await page
    .locator('link[rel="manifest"]')
    .evaluate((link) => (link as HTMLLinkElement).href)
  const response = await page.request.get(manifestUrl)
  expect(response.status()).toBe(200)
  const manifest = (await response.json()) as {
    name: string
    start_url: string
    scope: string
    display: string
    orientation: string
    icons: { src: string; sizes: string; purpose?: string }[]
  }
  const iconStatuses: { url: string; status: number }[] = []
  for (const icon of manifest.icons) {
    const url = new URL(icon.src, manifestUrl).href
    iconStatuses.push({ url, status: (await page.request.get(url)).status() })
  }
  return {
    manifestUrl,
    startUrlPath: new URL(manifest.start_url, manifestUrl).pathname,
    scopePath: new URL(manifest.scope, manifestUrl).pathname,
    display: manifest.display,
    orientation: manifest.orientation,
    name: manifest.name,
    icons: manifest.icons,
    iconStatuses,
  }
}

/** The installability facts of criterion 124, for an app served under `base`. */
export function expectInstallable(facts: ManifestFacts, base: string): void {
  expect(facts.startUrlPath).toBe(base)
  expect(facts.scopePath).toBe(base)
  expect(facts.display).toBe('standalone')
  expect(facts.orientation).toBe('portrait')
  expect(facts.name).not.toBe('')
  const sizes = facts.icons.map((icon) => icon.sizes)
  expect(sizes).toContain('192x192')
  expect(sizes).toContain('512x512')
  expect(facts.icons.some((icon) => icon.purpose?.split(/\s+/).includes('maskable'))).toBe(true)
  expect(facts.iconStatuses.filter((icon) => icon.status !== 200)).toEqual([])
}

/**
 * Criterion 65: the app was loaded once; offline, it starts and a step can be checked off.
 * Moves the clock to an open routine first (Monday morning), then goes offline and reloads.
 */
export async function expectWorksOffline(page: Page): Promise<void> {
  const failed: string[] = []
  page.on('requestfailed', (request) => failed.push(request.url()))
  await startHere(page)
  await setClock(page, 'Måndag', '07:00')
  await expect(nuRegion(page)).toBeVisible()
  await waitForServiceWorker(page)
  // Let the fonts and art the first view needs finish loading online.
  await page.evaluate(() => document.fonts.ready)

  await page.context().setOffline(true)
  failed.length = 0
  await page.reload()

  await expect(page.getByRole('main')).toBeVisible()
  await expect(nuRegion(page)).toBeVisible()
  await nuRegion(page).getByRole('button', { name: 'Klart ✓' }).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  expect(failed, 'requests that failed while offline (shell, fonts, art)').toEqual([])
  await page.context().setOffline(false)
}

/** Criterion 67: every screen of the spec, in one walk. Assertions are structural. */
export async function walkEveryScreen(page: Page): Promise<void> {
  // Welcome, then the active Nu view.
  await page.goto('./')
  await expect(page.getByRole('textbox', { name: 'Vad heter du?' })).toBeVisible()
  await completeWelcome(page, 'Alex')
  await setClock(page, 'Måndag', '07:00')
  await expect(nuRegion(page)).toBeVisible()

  // "Bara idag": a temporary step for today.
  await page.getByRole('button', { name: '+ Bara idag' }).click()
  await dialog(page, 'Lägg till steg').getByRole('button', { name: '✏️ Eget steg' }).click()
  await dialog(page, 'Ändra steg').getByRole('textbox', { name: 'Text' }).fill('Rita klart')
  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Klar', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: /Rita klart/ })).toBeVisible()

  // Editing: each tab, both sheets, the toast.
  await page.getByRole('button', { name: 'Inställningar' }).click()
  for (const name of ['Morgon', 'Eftermiddag', 'Kväll']) {
    await page.getByRole('tab', { name }).click()
    await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
  }
  await page.getByRole('tab', { name: 'Morgon' }).click()
  await page.getByRole('button', { name: /^Upp ur sängen/ }).click()
  await expect(dialog(page, 'Ändra steg')).toBeVisible()
  await dialog(page, 'Ändra steg').getByRole('button', { name: 'Ta bort', exact: true }).click()
  const toast = page.getByRole('status').filter({ hasText: 'Borttaget' })
  await expect(toast).toBeVisible()
  await toast.getByRole('button', { name: 'Ångra' }).click()
  await expect(toast).toHaveCount(0)
  await page.getByRole('button', { name: '+ Lägg till' }).click()
  await expect(dialog(page, 'Lägg till steg')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Settings: theme switch, the export button (no download is awaited), the new-person screen.
  await expect(settingsSection(page)).toBeVisible()
  await settingsSection(page)
    .getByRole('radiogroup', { name: 'Tema' })
    .getByRole('radio', { name: 'Skog' })
    .click()
  await expect(page.locator('html')).toHaveAttribute('data-direction', 'skog')
  await settingsSection(page).getByText('Säkerhetskopia').click()
  await expect(settingsSection(page).getByRole('button', { name: 'Exportera' })).toBeVisible()
  await settingsSection(page).getByRole('button', { name: '+ Ny person' }).click()
  await expect(page.getByRole('textbox', { name: 'Vad heter du?' })).toBeVisible()
  await page.getByRole('button', { name: 'Avbryt' }).click()
  await expect(settingsSection(page)).toBeVisible()
  await page.getByRole('button', { name: 'Tillbaka' }).click()

  // Nu view, time up: 10 minutes after the end time with steps left.
  await setClock(page, 'Måndag', '08:10')
  await expect(page.getByText('Dags att gå')).toBeVisible()

  // Nu view, all done: the celebration.
  await setClock(page, 'Måndag', '07:00')
  for (let done = 1; done <= STEP_COUNT + 1; done += 1) {
    await nuRegion(page).getByRole('button', { name: 'Klart ✓' }).click()
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(done)
  }
  await expect(
    page.getByRole('heading', { level: 2, name: 'Allt klart! Bra jobbat 🌟' }),
  ).toBeVisible()

  // Rest view.
  await quickJump(page, 'Vila')
  await expect(page.getByRole('heading', { level: 1, name: /Alex/ })).toBeVisible()
  await expect(nuRegion(page)).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}
