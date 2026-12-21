import { lessons, sentencesById, wordsById } from '../content/course.ts'

/** A local calendar day, "2026-12-21". The streak follows the phone's clock, not UTC. */
export type Day = string

export type Item = { box: number; due: Day }
export type Progress = {
  version: 1
  /** Finished sessions per day. */
  days: Record<Day, number>
  /** Lesson id to the day it was first finished. */
  done: Record<string, Day>
  items: Record<string, Item>
}

export const emptyProgress = (): Progress => ({ version: 1, days: {}, done: {}, items: {} })

export const dayOf = (d: Date): Day =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function addDays(day: Day, n: number): Day {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Monday is 0. */
export const weekday = (day: Day) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7

/** Days in a row up to today. A streak that reached yesterday still stands: today is not over. */
export function currentStreak(days: Progress['days'], today: Day): number {
  let day = days[today] ? today : addDays(today, -1)
  let n = 0
  while (days[day]) {
    n++
    day = addDays(day, -1)
  }
  return n
}

export function bestStreak(days: Progress['days']): number {
  let best = 0
  let run = 0
  let previous = ''
  for (const day of Object.keys(days).sort()) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1
    best = Math.max(best, run)
    previous = day
  }
  return best
}

/** Days until an item returns, by box. A miss sends it back to box 0. */
const INTERVALS = [1, 2, 4, 8, 16, 32, 64]

function schedule(item: Item | undefined, ok: boolean, today: Day): Item {
  if (!ok) return { box: 0, due: addDays(today, INTERVALS[0]) }
  // Practising early is fine but proves little, so it does not move the item up.
  if (item && item.due > today) return item
  const box = item ? Math.min(item.box + 1, INTERVALS.length - 1) : 1
  return { box, due: addDays(today, INTERVALS[box]) }
}

/** results: for each review item, whether every first attempt at it was right. */
export function finishSession(
  p: Progress,
  results: Record<string, boolean>,
  today: Day,
  lessonId?: string,
): Progress {
  const items = { ...p.items }
  for (const [key, ok] of Object.entries(results)) items[key] = schedule(items[key], ok, today)
  return {
    ...p,
    items,
    days: { ...p.days, [today]: (p.days[today] ?? 0) + 1 },
    done: lessonId && !p.done[lessonId] ? { ...p.done, [lessonId]: today } : p.done,
  }
}

const exists = (key: string) => (key.startsWith('w:') ? wordsById : sentencesById).has(key.slice(2))

export function dueItems(p: Progress, today: Day) {
  return Object.entries(p.items)
    .filter(([key, item]) => item.due <= today && exists(key))
    .sort(([, a], [, b]) => a.due.localeCompare(b.due) || a.box - b.box)
    .map(([key, item]) => ({ key, box: item.box }))
}

/** What to practise when nothing is due: the shakiest items first. */
export function weakestItems(p: Progress) {
  return Object.entries(p.items)
    .filter(([key]) => exists(key))
    .sort(([, a], [, b]) => a.box - b.box || a.due.localeCompare(b.due))
    .map(([key, item]) => ({ key, box: item.box }))
}

/** The first unfinished lesson, or undefined when the course is finished. */
export const nextLesson = (p: Progress) => lessons.find((l) => !p.done[l.id])

/** Reads a backup or stored state. Returns null when it is not ours. */
export function parseProgress(value: unknown): Progress | null {
  const p = value as Partial<Progress> | null
  const isMap = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
  const isDay = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
  if (!isMap(p) || p.version !== 1 || !isMap(p.days) || !isMap(p.done) || !isMap(p.items)) return null
  const ok =
    Object.entries(p.days).every(([d, n]) => isDay(d) && typeof n === 'number') &&
    Object.values(p.done).every(isDay) &&
    Object.values(p.items).every((i) => isMap(i) && Number.isInteger(i.box) && (i.box as number) >= 0 && isDay(i.due))
  return ok ? { version: 1, days: p.days, done: p.done, items: p.items } as Progress : null
}
