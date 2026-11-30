import { createContext, useContext } from 'react'
import type { HasArt } from '@/domain/art'

/** Which art files exist. Without a provider there are none, and the emoji are shown. */
export const ArtContext = createContext<HasArt>(() => false)

export const useArt = (): HasArt => useContext(ArtContext)

/** The address of a file in public/art/, under the app's base path. */
export const artUrl = (name: string) => `${import.meta.env.BASE_URL}art/${name}`
