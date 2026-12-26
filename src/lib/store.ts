import { useSyncExternalStore } from 'react'
import type { ExamId } from '../content/exams/types.ts'
import { emptyProgress, parseProgress, type Day, type Progress } from '../engine/progress.ts'

const PROGRESS = 'racha.progress'
const SETTINGS = 'racha.settings'
const REPORTS = 'racha.reports'
const SPEECH_LOG = 'racha.speechlog'

export type Settings = { listening: boolean; sayAnswers: boolean; slow: boolean; /** Speak even when the iPhone is on silent. */ throughSilent: boolean; lastBackup?: Day; /** The exam shown last, and the days the exams are booked for. */ exam?: ExamId; examDates?: Partial<Record<ExamId, Day>>; /** Where the app opens: the subject practised last. */ start?: 'home' | 'exams' }
const defaults: Settings = { listening: true, sayAnswers: true, slow: false, throughSilent: true }

/** A "report error" waiting to be sent. The id is made here, so sending it twice cannot save it twice. */
export type Report = { id: string; created_at: string; item: string; exercise: unknown; answer: string | null; comment: string }

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function loadProgress(): Progress {
  const raw = localStorage.getItem(PROGRESS)
  const stored = read(PROGRESS)
  const parsed = parseProgress(stored)
  // Never overwrite something unreadable: it may be the only copy of months of practice.
  if (raw && !parsed) localStorage.setItem(`${PROGRESS}.unreadable`, raw)
  // The same goes for originals from older versions, should their conversion ever turn out to be wrong.
  const version = (stored as { version?: number } | null)?.version
  if (raw && (version === 1 || version === 2)) localStorage.setItem(`${PROGRESS}.v${version}`, raw)
  return parsed ?? emptyProgress()
}

const loadReports = () => {
  const stored = read(REPORTS)
  return Array.isArray(stored) ? (stored as Report[]) : []
}

let state = {
  progress: loadProgress(),
  settings: { ...defaults, ...(read(SETTINGS) as Partial<Settings> | null) },
  reports: loadReports(),
}
const listeners = new Set<() => void>()

function set(next: Partial<typeof state>) {
  state = { ...state, ...next }
  if (next.progress) localStorage.setItem(PROGRESS, JSON.stringify(next.progress))
  if (next.settings) localStorage.setItem(SETTINGS, JSON.stringify(next.settings))
  if (next.reports) localStorage.setItem(REPORTS, JSON.stringify(next.reports))
  listeners.forEach((l) => l())
}

export const getState = () => state
export const setProgress = (progress: Progress) => set({ progress })
export const setSettings = (change: Partial<Settings>) => set({ settings: { ...state.settings, ...change } })
export const addReport = (report: Omit<Report, 'id' | 'created_at'>) =>
  set({ reports: [...state.reports, { ...report, id: crypto.randomUUID(), created_at: new Date().toISOString() }] })
export const loadSpeechLog = () => {
  const log = read(SPEECH_LOG)
  return Array.isArray(log) ? log.filter((l): l is string => typeof l === 'string') : []
}
/** Only the latest lines, so that repeated tests do not fill the storage. */
export const saveSpeechLog = (log: string[]) => localStorage.setItem(SPEECH_LOG, JSON.stringify(log.slice(-100)))
export const removeReport = (id: string) => set({ reports: state.reports.filter((r) => r.id !== id) })

export function useStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getState,
  )
}
