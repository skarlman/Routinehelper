import { expect, type Page } from '@playwright/test'

/** Records console errors and CSP and Trusted Types violations on the page. */
export async function watchForProblems(page: Page): Promise<() => Promise<string[]>> {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`))
  await page.addInitScript(() => {
    const store: string[] = []
    Object.defineProperty(window, '__cspViolations', { value: store })
    document.addEventListener('securitypolicyviolation', (event) => {
      store.push(
        `csp (${event.disposition}) ${event.effectiveDirective}: ${event.blockedURI} at ${event.sourceFile}:${String(event.lineNumber)}`,
      )
    })
  })
  return async () => {
    const csp = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    )
    return [...consoleErrors, ...csp]
  }
}

/** Completes the welcome or new-person screen that is showing: types the name and presses "Börja". */
export async function completeWelcome(page: Page, name = 'Alex'): Promise<void> {
  const nameField = page.getByRole('textbox', { name: 'Vad heter du?' })
  await expect(nameField).toBeVisible()
  await nameField.fill(name)
  await page.getByRole('button', { name: 'Börja' }).click()
  await expect(page.getByRole('main')).toBeVisible()
  await expect(nameField).toHaveCount(0)
}

/** Opens the app on a clean phone and starts as a new person. */
export async function startAs(page: Page, name = 'Alex'): Promise<void> {
  await page.goto('/')
  await completeWelcome(page, name)
}

/** Opens the settings (gear), chooses the theme under "Tema" and goes back. */
export async function setTheme(page: Page, label: 'Akvarell' | 'Skog' | 'Skymning'): Promise<void> {
  await page.getByRole('button', { name: 'Inställningar' }).click()
  const settings = page.getByRole('region', { name: 'Inställningar' })
  await settings
    .getByRole('radiogroup', { name: 'Tema' })
    .getByRole('radio', { name: label })
    .click()
  await page.getByRole('button', { name: 'Tillbaka' }).click()
}

/** Visible interactive elements smaller than 48x48 CSS px (0.5 px rounding tolerance). */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector =
      'button, a[href], input:not([type="hidden"]), select, textarea, [role="checkbox"], [role="tab"], [role="radio"]'
    const min = 48 - 0.5
    const offenders: string[] = []
    for (const element of document.querySelectorAll(selector)) {
      if (!element.checkVisibility()) continue
      const box = element.getBoundingClientRect()
      if (box.width >= min && box.height >= min) continue
      const labelledBy = element.getAttribute('aria-labelledby')
      const labelText = labelledBy
        ? labelledBy
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
        : ''
      const name = (element.getAttribute('aria-label') ?? (labelText || element.textContent))
        .trim()
        .slice(0, 40)
      offenders.push(
        `<${element.tagName.toLowerCase()}> "${name}" ${String(Math.round(box.width * 10) / 10)}x${String(Math.round(box.height * 10) / 10)}`,
      )
    }
    return offenders
  })
}
