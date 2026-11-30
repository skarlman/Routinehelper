import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { pagesMetaTags, parseHeaders } from './src/deploy/pages-headers.ts'

// deploy/headers is the source of truth for the production headers. `vite preview` (and the
// e2e suite) serves exactly these; every build also carries the CSP as a meta tag, because
// GitHub Pages cannot send headers (specs/acceptance-criteria.md, criterion 122).
const deployHeaders = parseHeaders(readFileSync('deploy/headers', 'utf8'))

// The path the app is served under: "/" by default, "/<repo>/" on GitHub Pages.
const base = process.env.VITE_BASE ?? '/'
if (!/^\/([A-Za-z0-9._-]+\/)*$/.test(base) || /\/\.+\//.test(base)) {
  throw new Error(`VITE_BASE must start and end with "/": ${base}`)
}

// PAGES_PREVIEW=1 serves a build the way GitHub Pages will: without any header.
const previewHeaders = process.env.PAGES_PREVIEW === '1' ? {} : deployHeaders

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'rutin-meta-csp',
      // Not in `pnpm dev`: the dev server injects styles, which the policy forbids.
      apply: 'build',
      transformIndexHtml: () => pagesMetaTags(deployHeaders),
    },
    VitePWA({
      registerType: 'autoUpdate',
      // Registered from src/main.tsx via `virtual:pwa-register`: no inline script, strict CSP.
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Rutinappen',
        short_name: 'Rutin',
        description: 'En lugn rutinapp för morgon, eftermiddag och kväll.',
        lang: 'sv',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        // Keep in sync with --color-background / --color-primary in src/styles/tokens.css.
        background_color: '#fbf7f0',
        theme_color: '#fbf7f0',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache the hashed app shell and art only; there is no API to cache.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,webm,woff2,ico}'],
        cleanupOutdatedCaches: true,
        // autoUpdate: a new service worker activates and takes control without user action.
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: `${base}index.html`,
        // One sw.js without importScripts: the enforced Trusted Types policy of deploy/headers
        // also applies inside the worker, where importScripts is a sink and no policy exists.
        inlineWorkboxRuntime: true,
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    sourcemap: false,
  },
  preview: {
    headers: previewHeaders,
  },
  test: {
    environment: 'jsdom',
    // A zone with daylight saving time, so that the DST cases in the time tests are real.
    env: { TZ: 'Europe/Berlin' },
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    // The token tests read the direction stylesheets as text (`?raw`).
    css: true,
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/ui/primitives/**'],
      // Spec: the domain has near-full coverage; no hard target for UI.
      thresholds: {
        'src/domain/**': { statements: 95, branches: 90, functions: 95, lines: 95 },
      },
    },
  },
})
