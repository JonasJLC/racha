import { useSyncExternalStore } from 'react'
import { dayOf, type Day } from '../engine/progress.ts'

const subscribe = (l: () => void) => {
  document.addEventListener('visibilitychange', l)
  const timer = setInterval(l, 60_000)
  return () => {
    document.removeEventListener('visibilitychange', l)
    clearInterval(timer)
  }
}

/** Today's date, kept right when the app is left open past midnight or brought back the next morning. */
export const useToday = (): Day => useSyncExternalStore(subscribe, () => dayOf(new Date()))
