import { expect, test } from 'vitest'
import { emptyExams, finishRound, mergeExams, parseExams, recordAnswer, type ExamProgress } from './exam-progress.ts'

const always = () => true
const play = (...answers: [id: string, right: boolean, day: string][]) =>
  answers.reduce((p, [id, right, day]) => recordAnswer(p, id, right, day), emptyExams())

test('an answer keeps its counts and how the first try went', () => {
  const p = play(['a', false, '2026-12-01'], ['a', true, '2026-12-02'])
  expect(p.answers.a).toMatchObject({ right: 1, wrong: 1, first: false, ok: true, since: '2026-12-01', last: '2026-12-02' })
})

test('a missed question comes back the next day', () => {
  expect(play(['a', false, '2026-12-01']).answers.a.due).toBe('2026-12-02')
})

test('answering right just after reading the explanation does not make it known', () => {
  const p = play(['a', false, '2026-12-01'], ['a', true, '2026-12-01'])
  expect(p.answers.a).toMatchObject({ ok: false, due: '2026-12-02', right: 1 })
})

test('a miss later the same day does make it unknown', () => {
  expect(play(['a', true, '2026-12-01'], ['a', false, '2026-12-01']).answers.a.ok).toBe(false)
})

test('merging does not depend on the order, and merging again changes nothing', () => {
  const day = '2026-12-01'
  const copies: ExamProgress[] = [
    emptyExams(),
    finishRound(play(['a', true, day], ['b', false, day]), day),
    finishRound(finishRound(play(['a', false, day], ['c', true, day]), day), '2026-12-02'),
    play(['a', false, day], ['a', true, '2026-12-03'], ['b', true, day]),
    play(['a', true, '2026-11-20'], ['a', true, '2026-12-03']),
  ]
  for (const a of copies)
    for (const b of copies) {
      const ab = mergeExams(a, b, always)
      expect(ab).toEqual(mergeExams(b, a, always))
      expect(mergeExams(ab, b, always)).toEqual(ab)
      expect(mergeExams(ab, a, always)).toEqual(ab)
      for (const c of copies) expect(mergeExams(ab, c, always)).toEqual(mergeExams(a, mergeExams(b, c, always), always))
    }
})

test('the first try is that of the copy that began first', () => {
  const early = play(['a', false, '2026-12-01'])
  const late = play(['a', true, '2026-12-02'])
  expect(mergeExams(early, late, always).answers.a).toMatchObject({ first: false, ok: true, since: '2026-12-01' })
})

test('practice from before an erase stays erased', () => {
  const old = finishRound(play(['a', true, '2026-12-01']), '2026-12-01')
  expect(mergeExams(emptyExams(), old, (day) => day > '2026-12-01')).toEqual(emptyExams())
})

test('stored practice is read back, and damaged practice is rejected', () => {
  const p = finishRound(play(['a', true, '2026-12-01']), '2026-12-01')
  expect(parseExams(JSON.parse(JSON.stringify(p)))).toEqual(p)
  for (const junk of [null, [], {}, { days: {} }, { ...p, days: { nope: 1 } }, { ...p, answers: { a: { ...p.answers.a, right: -1 } } }, { ...p, answers: { a: { ...p.answers.a, ok: 'yes' } } }])
    expect(parseExams(junk)).toBeNull()
})
