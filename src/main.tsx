import './trusted-types'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { systemClock } from './ports/clock'
import { createBrowserFilePort } from './ports/files'
import { createBrowserHistory } from './ports/history'
import { createBrowserSound } from './ports/sound'
import { createBrowserStorage } from './ports/storage'
import { createBrowserWakeLock } from './ports/wake-lock'
import { ART } from './art-manifest'
import { App } from './ui/App'
import './styles/app.css'

// registerType 'autoUpdate': a new deploy activates without any user action (spec).
registerSW({ immediate: true })

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element in index.html')

const storage = createBrowserStorage(systemClock)
const ports = {
  storage,
  sound: createBrowserSound(),
  wakeLock: createBrowserWakeLock(),
  files: createBrowserFilePort(),
  history: createBrowserHistory(window),
}

let app: ReactNode
if (import.meta.env.DEV || import.meta.env.VITE_PREVIEW_PANEL === '1') {
  // Development scaffolding: the static condition lets the bundler drop this branch, and
  // with it the panel's code, from builds made without the flag.
  const { PreviewApp } = await import('./ui/preview/PreviewApp')
  app = <PreviewApp {...ports} baseClock={systemClock} art={ART} />
} else {
  app = <App {...ports} clock={systemClock} art={ART} />
}

createRoot(root).render(<StrictMode>{app}</StrictMode>)
