import { useEffect, useRef } from 'react'

const TICK = 250

/**
 * Seconds of actual practice: the clock stands still while the app is in the background or paused.
 * Returns a function, so that the screen is not redrawn four times a second.
 */
export function useActiveSeconds(paused: () => boolean): () => number {
  const ms = useRef(0)
  const isPaused = useRef(paused)
  useEffect(() => {
    isPaused.current = paused
  })
  useEffect(() => {
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      // A phone that slept wakes up with one long tick, which was not practice.
      if (!document.hidden && !isPaused.current()) ms.current += Math.min(now - last, TICK * 4)
      last = now
    }, TICK)
    return () => clearInterval(timer)
  }, [])
  return () => ms.current / 1000
}
