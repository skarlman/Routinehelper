/**
 * Trusted Types default policy (OWASP A05, see deploy/headers).
 *
 * With `require-trusted-types-for 'script'`, every string passed to a DOM injection sink
 * goes through this policy. The only sink the app needs is the service worker
 * registration URL (under the app's base path); every other script URL is rejected, and there is deliberately no
 * createHTML/createScript, so HTML and script string sinks always fail.
 *
 * Imported first in main.tsx, before anything registers the service worker.
 */

const SERVICE_WORKER_FILE = 'sw.js'

/** `base` is the path the app is served under ("/", or "/<repo>/" on GitHub Pages). */
export function isAllowedScriptUrl(input: string, origin: string, base = '/'): boolean {
  try {
    const url = new URL(input, origin)
    return url.origin === origin && url.pathname === `${base}${SERVICE_WORKER_FILE}`
  } catch {
    return false
  }
}

interface TrustedTypePolicyOptions {
  createScriptURL?: (input: string) => string
}

interface TrustedTypesFactory {
  createPolicy: (name: string, options: TrustedTypePolicyOptions) => unknown
}

const factory = (globalThis as { trustedTypes?: TrustedTypesFactory }).trustedTypes

factory?.createPolicy('default', {
  createScriptURL: (input) => {
    if (isAllowedScriptUrl(input, globalThis.location.origin, import.meta.env.BASE_URL)) {
      return input
    }
    throw new TypeError(`Trusted Types: blocked script URL "${input}"`)
  },
})
