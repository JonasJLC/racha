import type { Day } from './progress.ts'

/** Checks on data from outside the app: a backup, the phone's storage or the server's copy. */
export type Fields = Record<string, unknown>
export const isMap = (x: unknown): x is Fields => typeof x === 'object' && x !== null && !Array.isArray(x)
export const isDay = (x: unknown): x is Day => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x))
export const areDays = (x: unknown) => isMap(x) && Object.entries(x).every(([d, n]) => isDay(d) && typeof n === 'number')
export const isCount = (x: unknown) => Number.isInteger(x) && (x as number) >= 0
export const isItem = (i: unknown): i is Fields =>
  isMap(i) &&
  Number.isFinite(i.s) && (i.s as number) >= 0.001 &&
  Number.isFinite(i.d) && (i.d as number) >= 1 && (i.d as number) <= 10 &&
  isDay(i.since) && isDay(i.last) && isDay(i.due)
