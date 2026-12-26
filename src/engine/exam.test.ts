import { expect, test } from 'vitest'
import { exams } from '../content/exams/index.ts'
import type { Exam } from '../content/exams/types.ts'
import { domainOf, isCorrect, milestonesOf, paceOf, planRound, readinessOf, scoreOf, weaknessesOf } from './exam.ts'
import { emptyExams, finishRound, recordAnswer } from './exam-progress.ts'
import { addDays } from './progress.ts'

const START = '2026-12-01'
const [exam] = exams

/** The same "chance" in every run. */
const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** Answers the questions right on every day they are due. */
function practise(ids: string[], days: number, from = emptyExams()) {
  let p = from
  for (let i = 0; i < days; i++) {
    const today = addDays(START, i)
    for (const id of ids) if (!p.answers[id] || p.answers[id].due <= today) p = recordAnswer(p, id, true, today)
  }
  return p
}
const all = exam.questions.map((q) => q.id)
const inDomain = (e: Exam, i: number) => e.questions.filter((q) => domainOf(e, q) === e.domains[i])

test('nobody is ready before they begin, or after meeting everything once', () => {
  expect(readinessOf(exam, {}, START)).toMatchObject({ score: 0, level: 'none', seen: 0, firstTry: null })
  const once = readinessOf(exam, practise(all, 1).answers, START)
  expect(once.seen).toBe(once.total)
  expect(once.level).not.toBe('ready')
})

test('keeping up with the reviews makes the learner ready, and a long break undoes it', () => {
  const { answers } = practise(all, 40)
  expect(readinessOf(exam, answers, addDays(START, 39)).level).toBe('ready')
  const later = readinessOf(exam, answers, addDays(START, 700))
  expect(later.score).toBeLessThan(readinessOf(exam, answers, addDays(START, 39)).score)
  expect(later.level).not.toBe('ready')
})

test('one untouched domain is enough not to be ready, whatever the total', () => {
  const skipped = new Set(inDomain(exam, exam.domains.length - 1).map((q) => q.id))
  const { answers } = practise(all.filter((id) => !skipped.has(id)), 60)
  const r = readinessOf(exam, answers, addDays(START, 59))
  expect(r.score).toBeGreaterThan(0.75)
  expect(r.level).toBe('close')
})

test('a domain counts by its weight in the exam', () => {
  const r = readinessOf(exam, practise(inDomain(exam, 0).map((q) => q.id), 30).answers, addDays(START, 29))
  const weights = exam.domains.reduce((n, d) => n + d.weight, 0)
  expect(r.score).toBeCloseTo((r.domains[0].score * exam.domains[0].weight) / weights)
})

test('a skill is a weakness until its questions are right on a later day', () => {
  const skill = exam.questions[0].skill
  const ids = exam.questions.filter((q) => q.skill === skill).slice(0, 2).map((q) => q.id)
  let p = recordAnswer(emptyExams(), ids[0], false, START)
  expect(weaknessesOf(exam, p.answers)).toEqual([])
  p = recordAnswer(p, ids[1], false, START)
  expect(weaknessesOf(exam, p.answers)).toMatchObject([{ skill: { id: skill }, missed: 2, answered: 2 }])
  for (const id of ids) p = recordAnswer(p, id, true, addDays(START, 1))
  expect(weaknessesOf(exam, p.answers)).toEqual([])
})

test('the pace spreads the unseen questions over the days left', () => {
  const r = readinessOf(exam, {}, START)
  expect(paceOf(r, addDays(START, 10), START)).toEqual({ days: 10, perDay: Math.ceil(r.total / 10) })
  expect(paceOf(r, START, START)).toEqual({ days: 0, perDay: r.total })
  expect(paceOf(r, addDays(START, -1), START)).toBeNull()
  expect(paceOf(r, undefined, START)).toBeNull()
})

test('a round has ten different questions with all their options', () => {
  for (const e of exams) {
    const round = planRound(e, {}, START, seeded())
    expect(new Set(round.map((r) => r.question.id)).size).toBe(10)
    for (const { question, options } of round) expect([...options].sort()).toEqual([...question.answers, ...question.wrong].sort())
  }
})

test('a round brings back missed questions, but leaves room for new ones', () => {
  let p = emptyExams()
  for (const id of all.slice(0, 8)) p = recordAnswer(p, id, false, START)
  const round = planRound(exam, p.answers, addDays(START, 1), seeded()).map((r) => r.question.id)
  expect(round.filter((id) => p.answers[id])).toHaveLength(5)
  expect(round).toHaveLength(10)
})

test('new questions follow the weights of the exam', () => {
  const counts = new Map<string, number>()
  const rng = seeded()
  for (let i = 0; i < 400; i++)
    for (const { question } of planRound(exam, {}, START, rng)) {
      const { id } = domainOf(exam, question)
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  const weights = exam.domains.reduce((n, d) => n + d.weight, 0)
  for (const d of exam.domains) expect(Math.abs((counts.get(d.id) ?? 0) / 4000 - d.weight / weights)).toBeLessThan(0.05)
})

test('a focused round stays on its topic', () => {
  for (const d of exam.domains) for (const { question } of planRound(exam, {}, START, seeded(), { domain: d.id })) expect(domainOf(exam, question)).toBe(d)
  const { skill } = exam.questions[0]
  const round = planRound(exam, {}, START, seeded(), { skill })
  expect(round.length).toBeGreaterThan(1)
  expect(round.every((r) => r.question.skill === skill)).toBe(true)
})

test('a round is never empty, even when all is answered today', () => {
  expect(planRound(exam, practise(all, 1).answers, START, seeded())).toHaveLength(10)
})

test('only every right option and nothing else is correct', () => {
  const q = exams.flatMap((e) => e.questions).find((x) => x.answers.length === 2)!
  expect(isCorrect(q, [...q.answers].reverse())).toBe(true)
  expect(isCorrect(q, q.answers.slice(0, 1))).toBe(false)
  expect(isCorrect(q, [q.answers[0], q.wrong[0]])).toBe(false)
})

test('points come from answers and finished rounds, and levels grow longer', () => {
  expect(scoreOf(emptyExams())).toEqual({ xp: 0, level: 1, into: 0, size: 100 })
  let p = emptyExams()
  for (const id of all.slice(0, 9)) p = recordAnswer(p, id, true, START)
  p = finishRound(recordAnswer(p, all[9], false, START), START)
  expect(scoreOf(p)).toEqual({ xp: 112, level: 2, into: 12, size: 200 })
})

test('milestones count up to their goal', () => {
  const done = (p = emptyExams(), today = START) => Object.fromEntries(milestonesOf(p, exams, today).map((m) => [m.id, m.done]))
  expect(done()).toMatchObject({ round: 0, week: 0, covered: 0 })
  let p = practise(all, 1)
  for (let i = 0; i < 7; i++) p = finishRound(p, addDays(START, i))
  expect(done(p, addDays(START, 6))).toMatchObject({ round: 1, week: 7, covered: 100, 'right-100': all.length })
})
