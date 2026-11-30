---
name: pwa
description: PWA setup and rules with vite-plugin-pwa — manifest, icons, precaching, autoUpdate, offline, wake lock, Android install. Use when touching the PWA options in vite.config.ts, the service worker, icons, the art precache, or install/update behavior.
---

# PWA

- registerType 'autoUpdate' is a spec decision (it overrides the generic "prompt" advice), with
  workbox skipWaiting + clientsClaim. Registration happens in src/main.tsx via
  `virtual:pwa-register`, never an inline script (strict CSP). src/trusted-types.ts allows
  exactly `/sw.js`.
- A new version takes over silently; all state is in localStorage, so nothing is lost. Never
  reload the page programmatically while a routine is running.
- Precache the hashed app shell and public/art only (globPatterns in vite.config.ts). No runtime
  caching of third parties (there are none).
- Manifest: name Rutinappen, lang sv, display standalone, orientation portrait, colors in sync with
  tokens.css. Icons are regenerated from public/logo.svg with
  `pnpm dlx @vite-pwa/assets-generator@2.0.0 --preset minimal-2023 public/logo.svg` (asks the
  user). The current logo is a placeholder; the real one comes from anidoodle.
- Target: Chrome on Android (install prompt works). iOS is out of scope for v1.
- Screen Wake Lock and the AudioContext unlock go through ports; feature-detect and degrade
  quietly, never crash.
- Verify with `pnpm e2e`: it builds, serves with the production headers, checks that the service
  worker controls the page and that a reload works offline.
