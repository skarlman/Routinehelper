import { useLayoutEffect } from 'react'
import type { Theme } from '@/domain/model'

/** Applies the theme to <html> before the browser paints, and lets the browser's `theme-color`
 * follow the theme's background token. `theme` is a validated enum value, never a raw stored
 * string. */
export function useTheme(theme: Theme): void {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.direction = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    const background = getComputedStyle(root).getPropertyValue('--background').trim()
    if (meta !== null && background !== '') meta.setAttribute('content', background)
  }, [theme])
}
