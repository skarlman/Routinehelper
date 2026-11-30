import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
// A second build made WITHOUT the preview flag, to prove the panel is not in it.
const NO_PREVIEW_PORT = 4174
const NO_PREVIEW_SPEC = /no-preview\.spec\.ts/
// A third build served the way GitHub Pages will: under a subpath and without any header.
const PAGES_PORT = 4175
const PAGES_BASE = '/Routinehelper/'
const PAGES_SPEC = /pages\.spec\.ts/
const isCI = Boolean(process.env.CI)

// E2E runs against the BUILT app served by `vite preview`, which sends the production
// headers from deploy/headers. Run with `pnpm e2e` (builds first).
// `dist` is the plain production build; `dist-preview` is built with VITE_PREVIEW_PANEL=1 so
// that the tests can move the clock. Only `dist` is ever deployed.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Target platform: Chrome on Android, portrait.
  projects: [
    {
      name: 'android-chrome',
      use: { ...devices['Pixel 7'] },
      testIgnore: [NO_PREVIEW_SPEC, PAGES_SPEC],
    },
    {
      name: 'android-chrome-no-preview',
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${NO_PREVIEW_PORT}` },
      testMatch: NO_PREVIEW_SPEC,
    },
    {
      name: 'android-chrome-pages',
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${PAGES_PORT}${PAGES_BASE}` },
      testMatch: PAGES_SPEC,
    },
  ],
  webServer: [
    {
      command: `pnpm exec vite preview --outDir dist-preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !isCI,
    },
    {
      command: `pnpm exec vite preview --port ${NO_PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${NO_PREVIEW_PORT}`,
      reuseExistingServer: !isCI,
    },
    {
      command: `pnpm exec vite preview --outDir dist-pages --port ${PAGES_PORT} --strictPort`,
      env: { VITE_BASE: PAGES_BASE, PAGES_PREVIEW: '1' },
      url: `http://localhost:${PAGES_PORT}${PAGES_BASE}`,
      reuseExistingServer: !isCI,
    },
  ],
})
