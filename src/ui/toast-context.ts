import { createContext, useContext } from 'react'

export interface ToastMessage {
  /** A new id for every toast: the timer starts over. */
  id: number
  text: string
  undo: () => void
}

/** Shows a toast with "Ångra". A new toast replaces the one that is showing. */
export type ShowToast = (text: string, undo: () => void) => void

export const ToastContext = createContext<ShowToast>(() => undefined)

export function useToast(): ShowToast {
  return useContext(ToastContext)
}
