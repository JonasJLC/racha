import { FSRS6_DEFAULT_WEIGHTS, FSRS6Model } from 'ts-fsrs/models/fsrs-6'
import { lessons, sentencesById, words, wordsById } from '../content/course.ts'
import type { Word } from '../content/types.ts'
import { emptyExams, mergeExams, parseExams, type ExamProgress } from './exam-progress.ts'
import { isDay, isItem, isMap, areDays, type Fields } from './validate.ts'

/** A local calendar day, "2026-12-21". The streak follows the phone's clock, not UTC. */
export type Day = string

/** How an answer went: a miss, right with a slip in accents or spelling, or clean. */
export type Rating = 'again' | 'hard' | 'good'

export type Item = {
  /** FSRS stability: days until the chance of remembering falls to 90%. */
  s: number
  /** FSRS difficulty, 1 to 10. */
  d: number
  /** First and latest day it was practised. */
  since: Day
  last: Day
  due: Day
}

export type Progress = {
  version: 3
  /** Finished sessions per day. */
  days: Record<Day, number>
  items: Record<string, Item>
  /** Exam practice, kept apart from the Spanish: it has its own days and streak. */
  exams: ExamProgress
  /** When progress was last erased or replaced on purpose, so that syncing does not bring the old data back. */
  reset?: { at: number; day: Day }
}

export const emptyProgress = (): Progress => ({ version: 3, days: {}, items: {}, exams: emptyExams() })

export const wordKey = (es: string) => `w:${es}`
export const sentenceKey = (es: string) => `s:${es}`

export const dayOf = (d: Date): Day =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function addDays(day: Day, n: number): Day {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export const daysBetween = (from: Day, to: Day) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/** Monday is 0. */
export const weekday = (day: Day) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7

const DAYS_PER_FREEZE = 7
const MAX_FREEZES = 2

export type Streak = {
  current: number
  best: number
  /** Freezes left to use. */
  freezes: number
  /** Missed days that a freeze covered. */
  frozen: Set<Day>
}

/**
 * Replays the whole history, so freezes need no storage of their own and two devices always agree.
 * A freeze keeps the streak alive but does not make it longer. Today is not over, so it is never a missed day.
 */
export function streakOf(days: Progress['days'], today: Day): Streak {
  const out: Streak = { current: 0, best: 0, freezes: 0, frozen: new Set() }
  const first = Object.keys(days).sort()[0]
  if (!first) return out
  let practised = 0
  for (let day = first; day <= today; day = addDays(day, 1)) {
    if (days[day]) {
      out.current++
      practised++
      if (practised % DAYS_PER_FREEZE === 0) out.freezes = Math.min(out.freezes + 1, MAX_FREEZES)
    } else if (day === today) {
      break
    } else if (out.current && out.freezes) {
      out.freezes--
      out.frozen.add(day)
    } else {
      out.current = 0
    }
    out.best = Math.max(out.best, out.current)
  }
  return out
}

/** Whole days only: a second round the same day proves little about memory, so FSRS's steps within a day are switched off. */
const fsrs = FSRS6Model.create({
  config: { weights: [...FSRS6_DEFAULT_WEIGHTS], enableShortTerm: false, numRelearningSteps: 0 },
})
const RETENTION = 0.9
const MAX_INTERVAL = 365
const GRADE = { again: 1, hard: 2, good: 3 } as const

export function schedule(item: Item | undefined, rating: Rating, today: Day): Item {
  // Getting it right again the same day proves nothing new, and must not postpone something just missed.
  if (item && rating !== 'again' && item.last >= today) return item
  const next = fsrs.step({
    memoryState: item ? { stability: item.s, difficulty: item.d } : null,
    rating: GRADE[rating],
    elapsedDays: item ? Math.max(0, daysBetween(item.last, today)) : 0,
  })
  const interval = rating === 'again' ? 1 : Math.min(fsrs.nextInterval(next, RETENTION), MAX_INTERVAL)
  return { s: next.stability, d: next.difficulty, since: item?.since ?? today, last: today, due: addDays(today, interval) }
}

/** results: for each review item, its worst rating in the session. */
export function finishSession(p: Progress, results: Record<string, Rating>, today: Day): Progress {
  const items = { ...p.items }
  for (const [key, rating] of Object.entries(results)) {
    // Sentences are met in passing, so a new one only joins the reviews when it went wrong.
    if (key.startsWith('s:') && !items[key] && rating !== 'again') continue
    items[key] = schedule(items[key], rating, today)
  }
  return { ...p, items, days: { ...p.days, [today]: (p.days[today] ?? 0) + 1 } }
}

const exists = (key: string) => (key.startsWith('w:') ? wordsById : sentencesById).has(key.slice(2))

const keysBy = (p: Progress, keep: (i: Item) => boolean, order: (a: Item, b: Item) => number) =>
  Object.entries(p.items)
    .filter(([key, item]) => keep(item) && exists(key))
    .sort(([, a], [, b]) => order(a, b))
    .map(([key]) => key)

/** Longest overdue first, then the shakiest. */
export const dueItems = (p: Progress, today: Day) =>
  keysBy(p, (i) => i.due <= today, (a, b) => a.due.localeCompare(b.due) || a.s - b.s)

/** What to practise when nothing is due: the shakiest items first. */
export const weakestItems = (p: Progress) => keysBy(p, () => true, (a, b) => a.s - b.s)

export const NEW_PER_ROUND = 3

/** The next words in course order. There is no limit per day: every round moves on. */
export const newWords = (p: Progress): Word[] => words.filter((w) => !p.items[wordKey(w.es)]).slice(0, NEW_PER_ROUND)

export type Level = { number: number; title: string }

/** The level is the lesson the next new word belongs to. Undefined once every word has been met. */
export function levelOf(p: Progress): Level | undefined {
  const at = lessons.findIndex((l) => l.words.some((w) => !p.items[wordKey(w.es)]))
  return at < 0 ? undefined : { number: at + 1, title: lessons[at].title }
}

/** Adds the days of an older copy that still count. */
export function mergeDays(newer: Record<Day, number>, older: Record<Day, number>, counts: (day: Day) => boolean) {
  const days = { ...newer }
  for (const [day, n] of Object.entries(older)) if (counts(day)) days[day] = Math.max(days[day] ?? 0, n)
  return days
}

/** Combines two copies of the progress, such as the phone's and the server's. The order does not matter. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const [older, newer] = (a.reset?.at ?? 0) <= (b.reset?.at ?? 0) ? [a, b] : [b, a]
  const isSame = (older.reset?.at ?? 0) === (newer.reset?.at ?? 0)
  // From a copy that missed the reset, only what was practised after that day still counts.
  const counts = (day: Day) => isSame || day > newer.reset!.day
  const days = mergeDays(newer.days, older.days, counts)
  const items = { ...newer.items }
  for (const [key, item] of Object.entries(older.items)) {
    if (!counts(item.last)) continue
    const other = items[key]
    if (!other || item.last > other.last || (item.last === other.last && isWeaker(item, other))) items[key] = item
  }
  const exams = mergeExams(newer.exams, older.exams, counts)
  return { version: 3, days, items, exams, ...(newer.reset && { reset: newer.reset }) }
}

export const isWeaker = (a: Item, b: Item) => (a.due !== b.due ? a.due < b.due : a.s < b.s)

/** Marks progress that replaces everything before it: a restored backup, or a clean slate. */
export const asReplacement = (p: Progress, now: Date): Progress => ({ ...p, reset: { at: now.getTime(), day: dayOf(now) } })

/** Days between reviews in version 1, by box. */
const V1_INTERVALS = [1, 2, 4, 8, 16, 32, 64]

/** Version 1 had boxes with fixed intervals. The interval becomes the stability, and due dates stay as they were. */
function fromVersion1(p: Fields): Progress | null {
  if (!areDays(p.days) || !isMap(p.items)) return null
  const items: Record<string, Item> = {}
  for (const [key, i] of Object.entries(p.items)) {
    if (!isMap(i) || !Number.isInteger(i.box) || (i.box as number) < 0 || !isDay(i.due)) return null
    const interval = V1_INTERVALS[Math.min(i.box as number, V1_INTERVALS.length - 1)]
    const last = addDays(i.due, -interval)
    items[key] = { s: interval, d: i.box === 0 ? 7 : 5, since: last, last, due: i.due }
  }
  return { version: 3, days: p.days as Progress['days'], items, exams: emptyExams() }
}

/** Reads a backup, stored state or the server's copy. Returns null when it is not ours. */
export function parseProgress(value: unknown): Progress | null {
  if (!isMap(value)) return null
  if (value.version === 1) return fromVersion1(value)
  const { version, days, items, reset } = value
  // Version 2 had no exams. Everything else is unchanged.
  const exams = version === 2 ? emptyExams() : version === 3 ? parseExams(value.exams) : null
  if (!exams || !areDays(days) || !isMap(items)) return null
  if (!Object.values(items).every(isItem)) return null
  if (reset !== undefined && !(isMap(reset) && Number.isFinite(reset.at) && isDay(reset.day))) return null
  return { version: 3, days, items, exams, ...(reset !== undefined && { reset }) } as Progress
}
