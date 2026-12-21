import { useSyncExternalStore } from 'react'
import { emptyProgress, parseProgress, type Day, type Progress } from '../engine/progress.ts'

const PROGRESS = 'racha.progress'
const SETTINGS = 'racha.settings'

export type Settings = { listening: boolean; sayAnswers: boolean; slow: boolean; lastBackup?: Day }
const defaults: Settings = { listening: true, sayAnswers: true, slow: false }

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function loadProgress(): Progress {
  const raw = localStorage.getItem(PROGRESS)
  const parsed = parseProgress(read(PROGRESS))
  // Never overwrite something unreadable: it may be the only copy of months of practice.
  if (raw && !parsed) localStorage.setItem(`${PROGRESS}.unreadable`, raw)
  return parsed ?? emptyProgress()
}

let state = { progress: loadProgress(), settings: { ...defaults, ...(read(SETTINGS) as Partial<Settings> | null) } }
const listeners = new Set<() => void>()

function set(next: Partial<typeof state>) {
  state = { ...state, ...next }
  if (next.progress) localStorage.setItem(PROGRESS, JSON.stringify(next.progress))
  if (next.settings) localStorage.setItem(SETTINGS, JSON.stringify(next.settings))
  listeners.forEach((l) => l())
}

export const getState = () => state
export const setProgress = (progress: Progress) => set({ progress })
export const setSettings = (change: Partial<Settings>) => set({ settings: { ...state.settings, ...change } })

export function useStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getState,
  )
}
