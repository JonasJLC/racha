import { describe, expect, test } from 'vitest'
import { exams } from './index.ts'

test('question ids are unique across the exams', () => {
  const ids = exams.flatMap((e) => e.questions.map((q) => q.id))
  expect(new Set(ids).size).toBe(ids.length)
})

describe.each(exams)('$name', (exam) => {
  const skills = exam.domains.flatMap((d) => d.skills.map((s) => s.id))

  test('the weights add up to 100, and skill ids are unique', () => {
    expect(exam.domains.reduce((n, d) => n + d.weight, 0)).toBe(100)
    expect(new Set(skills).size).toBe(skills.length)
  })

  test('every skill has questions, and every question a known skill', () => {
    for (const q of exam.questions) expect(skills, q.id).toContain(q.skill)
    for (const s of skills) expect(exam.questions.filter((q) => q.skill === s).length, s).toBeGreaterThanOrEqual(2)
  })

  test('each domain has about as many questions as it weighs in the exam', () => {
    for (const d of exam.domains) {
      const n = exam.questions.filter((q) => d.skills.some((s) => s.id === q.skill)).length
      expect(Math.abs((100 * n) / exam.questions.length - d.weight), d.id).toBeLessThanOrEqual(5)
    }
  })

  test('questions can be answered: four different options, and "Choose two" where two are right', () => {
    for (const q of exam.questions) {
      const options = [...q.answers, ...q.wrong]
      expect(options, q.id).toHaveLength(4)
      expect(new Set(options).size, q.id).toBe(4)
      expect(q.answers.length === 2, q.id).toBe(q.ask.endsWith('Choose two.'))
      expect(q.answers.length, q.id).toBeLessThanOrEqual(2)
    }
  })

  test('texts are short enough for a phone, and every question names its source', () => {
    for (const q of exam.questions) {
      expect(q.ask.length, q.id).toBeLessThanOrEqual(200)
      for (const o of [...q.answers, ...q.wrong]) expect(o.length, `${q.id}: ${o}`).toBeLessThanOrEqual(75)
      expect(q.why.length, q.id).toBeLessThanOrEqual(200)
      expect(q.source, q.id).toMatch(/^https:\/\//)
    }
  })

  test('the length of an option gives nothing away', () => {
    const single = exam.questions.filter((q) => q.answers.length === 1)
    const longest = single.filter((q) => q.wrong.every((w) => w.length < q.answers[0].length))
    const shortest = single.filter((q) => q.wrong.every((w) => w.length > q.answers[0].length))
    // By chance it would be a quarter each.
    expect(longest.length / single.length).toBeLessThan(0.3)
    expect(shortest.length / single.length).toBeLessThan(0.3)
  })
})
