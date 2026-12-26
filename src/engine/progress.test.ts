import { expect, test } from 'vitest'
import { lessons, words } from '../content/course.ts'
import {
  addDays,
  asReplacement,
  dayOf,
  dueItems,
  emptyProgress,
  finishSession,
  levelOf,
  mergeProgress,
  newWords,
  parseProgress,
  streakOf,
  weekday,
  type Progress,
} from './progress.ts'

/** Practised days: n in a row from the given day. */
const run = (from: string, n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(from, i), 1]))

test('days', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2026-03-29', 1)).toBe('2026-03-30') // clocks change in Europe
  expect(weekday('2026-12-21')).toBe(0)
  expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
})

test('streak stands until a whole day is missed', () => {
  const days = { '2026-12-18': 1, '2026-12-19': 2, '2026-12-20': 1 }
  expect(streakOf(days, '2026-12-20').current).toBe(3)
  expect(streakOf(days, '2026-12-21').current).toBe(3)
  expect(streakOf(days, '2026-12-22')).toMatchObject({ current: 0, best: 3 })
  expect(streakOf({}, '2026-12-22')).toMatchObject({ current: 0, best: 0, freezes: 0 })
})

test('a freeze is earned per 7 completed days, and at most 2 are stored', () => {
  expect(streakOf(run('2026-12-01', 6), '2026-12-06').freezes).toBe(0)
  expect(streakOf(run('2026-12-01', 7), '2026-12-07').freezes).toBe(1)
  expect(streakOf(run('2026-12-01', 21), '2026-12-21').freezes).toBe(2)
})

test('a freeze covers a missed day without lengthening the streak, and today never costs one', () => {
  const week = run('2026-12-01', 7)
  expect(streakOf(week, '2026-12-08')).toMatchObject({ current: 7, freezes: 1 })
  const missed = streakOf(week, '2026-12-09')
  expect(missed).toMatchObject({ current: 7, freezes: 0 })
  expect([...missed.frozen]).toEqual(['2026-12-08'])
  expect(streakOf({ ...week, '2026-12-09': 1 }, '2026-12-09')).toMatchObject({ current: 8, best: 8 })
  expect(streakOf(week, '2026-12-10')).toMatchObject({ current: 0, best: 7 })
})

test('clean answers come back later than slips, and misses come back the next day', () => {
  const p = finishSession(emptyProgress(), { 'w:hola': 'good', 'w:no': 'hard', 'w:adiós': 'again' }, '2026-12-01')
  const { 'w:hola': good, 'w:no': hard, 'w:adiós': again } = p.items
  expect(again.due).toBe('2026-12-02')
  expect(hard.s).toBeLessThan(good.s)
  expect(dueItems(p, '2026-12-02')).toContain('w:adiós')

  let known = p
  const gaps: number[] = []
  for (let i = 0; i < 4; i++) {
    const { due } = known.items['w:hola']
    known = finishSession(known, { 'w:hola': 'good' }, due)
    gaps.push(Date.parse(known.items['w:hola'].due) - Date.parse(due))
  }
  expect(gaps).toEqual([...gaps].sort((a, b) => a - b))
  const day = known.items['w:hola'].due
  const lapsed = finishSession(known, { 'w:hola': 'again' }, day)
  expect(lapsed.items['w:hola'].due).toBe(addDays(day, 1))
  expect(lapsed.items['w:hola'].s).toBeLessThan(known.items['w:hola'].s)
})

test('a second round the same day cannot postpone what was missed in the first', () => {
  const p = finishSession(emptyProgress(), { 'w:hola': 'again' }, '2026-12-01')
  expect(finishSession(p, { 'w:hola': 'good' }, '2026-12-01').items).toEqual(p.items)
})

test('a new sentence joins the reviews only when it was missed', () => {
  const p = finishSession(emptyProgress(), { 's:Me llamo Ana': 'good', 's:No, gracias': 'again' }, '2026-12-01')
  expect(Object.keys(p.items)).toEqual(['s:No, gracias'])
})

test('three new words a round, in course order', () => {
  expect(newWords(emptyProgress()).map((w) => w.es)).toEqual(['hola', 'adiós', 'gracias'])
  const p = finishSession(emptyProgress(), { 'w:hola': 'good', 'w:adiós': 'again' }, '2026-12-01')
  expect(newWords(p).map((w) => w.es)).toEqual(['gracias', 'buenos días', 'buenas noches'])
})

test('the level rises when every word of a lesson has been met, and ends with the course', () => {
  const met = (list: typeof words) => finishSession(emptyProgress(), Object.fromEntries(list.map((w) => [`w:${w.es}`, 'good' as const])), '2026-12-01')
  const { length } = lessons[0].words
  expect(levelOf(emptyProgress())?.number).toBe(1)
  expect(levelOf(met(words.slice(0, length - 1)))?.number).toBe(1)
  expect(levelOf(met(words.slice(0, length)))).toEqual({ number: 2, title: lessons[1].title })
  expect(levelOf(met(words))).toBeUndefined()
})

const version1 = {
  version: 1,
  days: { '2026-12-01': 2 },
  done: { 'u1-l1': '2026-12-01' },
  items: { 'w:hola': { box: 3, due: '2026-12-09' }, 'w:adiós': { box: 0, due: '2026-12-02' } },
}

test('version 1 progress keeps its days, items and due dates', () => {
  const p = parseProgress(version1)!
  expect(p.version).toBe(3)
  expect(p.days).toEqual(version1.days)
  expect(p.items['w:hola']).toEqual({ s: 8, d: 5, since: '2026-12-01', last: '2026-12-01', due: '2026-12-09' })
  expect(p.items['w:adiós'].due).toBe('2026-12-02')
  expect(parseProgress(p)).toEqual(p)
  const after = finishSession(p, { 'w:hola': 'good', 'w:adiós': 'good' }, '2026-12-09')
  expect(after.items['w:hola'].due > after.items['w:adiós'].due).toBe(true)
})

test('version 2 progress keeps everything and starts without exam practice', () => {
  const p = asReplacement(finishSession(emptyProgress(), { 'w:hola': 'good' }, '2026-12-01'), new Date(2026, 11, 2))
  const { exams, ...rest } = p
  expect(parseProgress({ ...rest, version: 2 })).toEqual(p)
  expect(exams).toEqual({ days: {}, answers: {} })
})

test('backups round-trip and junk is refused', () => {
  const p = asReplacement(finishSession(emptyProgress(), { 'w:hola': 'good' }, '2026-12-01'), new Date(2026, 11, 2))
  expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p)
  const item = p.items['w:hola']
  const junk = [
    null, 3, {}, { ...p, version: 4 }, { ...p, exams: undefined }, { ...p, days: { yesterday: 1 } }, { ...p, reset: {} },
    { ...p, items: { a: { ...item, s: 0 } } }, { ...p, items: { a: { ...item, due: 'soon' } } },
    { ...version1, items: { a: { box: -1, due: '2026-12-01' } } },
  ]
  for (const j of junk) expect(parseProgress(j)).toBeNull()
})

const both = (a: Progress, b: Progress) => {
  const merged = mergeProgress(a, b)
  expect(mergeProgress(b, a)).toEqual(merged)
  expect(mergeProgress(merged, a)).toEqual(merged)
  return merged
}

test('merging keeps every day and the latest practice of each item, whichever side it is on', () => {
  const base = finishSession(emptyProgress(), { 'w:hola': 'good', 'w:no': 'good' }, '2026-12-01')
  const phone = finishSession(base, { 'w:hola': 'again' }, '2026-12-03')
  const server = finishSession(base, { 'w:no': 'good', 'w:sí': 'good' }, '2026-12-04')
  const merged = both(phone, server)
  expect(Object.keys(merged.days)).toEqual(expect.arrayContaining(['2026-12-01', '2026-12-03', '2026-12-04']))
  expect(merged.items['w:hola']).toEqual(phone.items['w:hola'])
  expect(merged.items['w:no']).toEqual(server.items['w:no'])
  expect(merged.items['w:sí']).toEqual(server.items['w:sí'])
  expect(both(emptyProgress(), server)).toEqual(server)
})

test('a miss wins when both sides practised the same item on the same day', () => {
  const missed = finishSession(emptyProgress(), { 'w:hola': 'again' }, '2026-12-01')
  const right = finishSession(emptyProgress(), { 'w:hola': 'good' }, '2026-12-01')
  expect(both(missed, right).items).toEqual(missed.items)
})

test('erased progress stays erased, but practice since then is kept', () => {
  const old = finishSession(emptyProgress(), { 'w:hola': 'good' }, '2026-12-01')
  const erased = asReplacement(emptyProgress(), new Date(2026, 11, 2, 12))
  expect(both(old, erased)).toEqual(erased)
  const later = finishSession(old, { 'w:no': 'good' }, '2026-12-05')
  const merged = both(later, erased)
  expect(Object.keys(merged.days)).toEqual(['2026-12-05'])
  expect(Object.keys(merged.items)).toEqual(['w:no'])
})
