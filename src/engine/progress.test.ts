import { expect, test } from 'vitest'
import { addDays, bestStreak, currentStreak, dayOf, dueItems, emptyProgress, finishSession, parseProgress, weekday } from './progress.ts'

test('days', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2026-03-29', 1)).toBe('2026-03-30') // clocks change in Europe
  expect(weekday('2026-12-21')).toBe(0)
  expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
})

test('streak stands until a whole day is missed', () => {
  const days = { '2026-12-18': 1, '2026-12-19': 2, '2026-12-20': 1 }
  expect(currentStreak(days, '2026-12-20')).toBe(3)
  expect(currentStreak(days, '2026-12-21')).toBe(3)
  expect(currentStreak(days, '2026-12-22')).toBe(0)
  expect(bestStreak({ ...days, '2026-12-25': 1 })).toBe(3)
  expect(bestStreak({})).toBe(0)
})

test('items climb when right on time, wait when early, and restart on a miss', () => {
  let p = finishSession(emptyProgress(), { 'w:hola': true, 'w:adiós': false }, '2026-12-01', 'u1-l1')
  expect(p.done).toEqual({ 'u1-l1': '2026-12-01' })
  expect(p.items['w:hola']).toEqual({ box: 1, due: '2026-12-03' })
  expect(dueItems(p, '2026-12-02').map((i) => i.key)).toEqual(['w:adiós'])
  p = finishSession(p, { 'w:hola': true }, '2026-12-02')
  expect(p.items['w:hola']).toEqual({ box: 1, due: '2026-12-03' })
  p = finishSession(p, { 'w:hola': true }, '2026-12-03')
  expect(p.items['w:hola']).toEqual({ box: 2, due: '2026-12-07' })
  p = finishSession(p, { 'w:hola': false }, '2026-12-07')
  expect(p.items['w:hola']).toEqual({ box: 0, due: '2026-12-08' })
})

test('backups round-trip and junk is refused', () => {
  const p = finishSession(emptyProgress(), { 'w:hola': true }, '2026-12-01', 'u1-l1')
  expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p)
  for (const junk of [null, 3, {}, { ...p, version: 2 }, { ...p, days: { yesterday: 1 } }, { ...p, items: { a: { box: -1, due: '2026-12-01' } } }])
    expect(parseProgress(junk)).toBeNull()
})
