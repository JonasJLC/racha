import { FSRS6_DEFAULT_WEIGHTS, forgettingCurve } from 'ts-fsrs/models/fsrs-6'
import type { Domain, Exam, Question, Skill } from '../content/exams/types.ts'
import type { Answer, ExamProgress } from './exam-progress.ts'
import { daysBetween, streakOf, type Day } from './progress.ts'

type Answers = ExamProgress['answers']

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** The domain a question belongs to. */
export const domainOf = (exam: Exam, q: Question) => exam.domains.find((d) => d.skills.some((s) => s.id === q.skill))!
export const skillOf = (exam: Exam, q: Question) => domainOf(exam, q).skills.find((s) => s.id === q.skill)!

/* How prepared the learner is */

/** How far ahead to look. An answer that sits today but is gone in two weeks does not make anyone ready. */
const HORIZON = 14
/** Passing takes about 70 of 100, and the real questions are new ones, so ready means having some to spare. */
export const TARGET = { overall: 0.8, each: 0.65 }

/** The chance that an answer is still remembered in two weeks. Unseen or missed questions count as not known. */
function retention(answer: Answer | undefined, today: Day) {
  if (!answer?.ok) return 0
  return forgettingCurve(FSRS6_DEFAULT_WEIGHTS, Math.max(0, daysBetween(answer.last, today)) + HORIZON, answer.s)
}

export type Level = 'none' | 'basics' | 'underway' | 'close' | 'ready'

export type DomainReadiness = { domain: Domain; score: number; seen: number; total: number }

export type Readiness = {
  /** 0 to 1, the domains weighted as in the exam. */
  score: number
  level: Level
  domains: DomainReadiness[]
  seen: number
  total: number
  /** Share of questions answered right the first time, or null before the first answer. */
  firstTry: number | null
}

export function readinessOf(exam: Exam, answers: Answers, today: Day): Readiness {
  const domains = exam.domains.map((domain) => {
    const questions = exam.questions.filter((q) => domain.skills.some((s) => s.id === q.skill))
    return {
      domain,
      score: mean(questions.map((q) => retention(answers[q.id], today))),
      seen: questions.filter((q) => answers[q.id]).length,
      total: questions.length,
    }
  })
  const score = sum(domains.map((d) => d.score * d.domain.weight)) / sum(domains.map((d) => d.domain.weight))
  const met = exam.questions.map((q) => answers[q.id]).filter((a) => a !== undefined)
  const level: Level = !met.length
    ? 'none'
    : score >= TARGET.overall && domains.every((d) => d.score >= TARGET.each)
      ? 'ready'
      : score >= 0.6
        ? 'close'
        : score >= 0.3
          ? 'underway'
          : 'basics'
  return {
    score,
    level,
    domains,
    seen: met.length,
    total: exam.questions.length,
    firstTry: met.length ? met.filter((a) => a.first).length / met.length : null,
  }
}

export type Weakness = { skill: Skill; domain: Domain; missed: number; answered: number }

/**
 * Skills where the learner is struggling: at least half of the answered questions, or three of them, are not known right now.
 * A skill leaves the list again once its questions are answered right on a later day.
 */
export function weaknessesOf(exam: Exam, answers: Answers): Weakness[] {
  return exam.domains
    .flatMap((domain) =>
      domain.skills.map((skill) => {
        const met = exam.questions.filter((q) => q.skill === skill.id && answers[q.id])
        return { skill, domain, answered: met.length, missed: met.filter((q) => !answers[q.id].ok).length }
      }),
    )
    // One question says too little about a whole skill.
    .filter((w) => w.answered >= 2 && (w.missed >= 3 || w.missed / w.answered >= 0.5))
    .sort((a, b) => b.missed / b.answered - a.missed / a.answered || b.missed - a.missed)
}

/** Days until the exam and the new questions a day it takes to have met them all. Null once the day has passed. */
export function paceOf(readiness: Readiness, examDay: Day | undefined, today: Day) {
  if (!examDay || examDay < today) return null
  const days = daysBetween(today, examDay)
  return { days, perDay: Math.ceil((readiness.total - readiness.seen) / Math.max(1, days)) }
}

/* A round */

export const ROUND_SECONDS = 300
const ROUND_LENGTH = 10
/** Reviews never fill a round while there are new questions left. */
const MAX_REVIEWS = 5

/** What a round is about: everything, or one domain or skill. */
export type Focus = { domain: string } | { skill: string }

export type RoundQuestion = { question: Question; options: string[] }

export function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Draws without putting back. A question with twice the weight is twice as likely to come next. */
function draw(pool: { q: Question; weight: number }[], n: number, rng: () => number): Question[] {
  const left = [...pool]
  const out: Question[] = []
  while (out.length < n && left.length) {
    let at = rng() * sum(left.map((x) => x.weight))
    let i = 0
    while (i < left.length - 1 && (at -= left[i].weight) >= 0) i++
    out.push(left.splice(i, 1)[0].q)
  }
  return out
}

/** Due reviews first, then new questions where the exam and the learner's gaps call for them, then the shakiest. */
export function planRound(exam: Exam, answers: Answers, today: Day, rng: () => number, focus?: Focus): RoundQuestion[] {
  const pool = exam.questions.filter(
    (q) => !focus || ('skill' in focus ? q.skill === focus.skill : domainOf(exam, q).id === focus.domain),
  )
  const met = pool
    .filter((q) => answers[q.id])
    .sort((x, y) => {
      const [a, b] = [answers[x.id], answers[y.id]]
      return Number(a.ok) - Number(b.ok) || a.due.localeCompare(b.due) || a.s - b.s
    })
  const due = met.filter((q) => answers[q.id].due <= today)

  const { domains } = readinessOf(exam, answers, today)
  const weak = new Set(weaknessesOf(exam, answers).map((w) => w.skill.id))
  const unseen = pool
    .filter((q) => !answers[q.id])
    .map((q) => {
      const d = domains.find((x) => x.domain.id === domainOf(exam, q).id)!
      // Shared among what is left of the domain, so that a domain with many questions does not crowd out the others.
      const share = d.domain.weight / (d.total - d.seen)
      return { q, weight: share * (1.1 - d.score) * (weak.has(q.skill) ? 2 : 1) }
    })

  const reviews = due.slice(0, MAX_REVIEWS)
  const fresh = draw(unseen, ROUND_LENGTH - reviews.length, rng)
  const chosen = [...reviews, ...fresh]
  // Nothing new left: more reviews, then whatever is shakiest, and only at last what was already answered today.
  const rest = met.filter((q) => !reviews.includes(q))
  const isToday = (q: Question) => answers[q.id].last === today
  const fill = [...rest.filter((q) => due.includes(q)), ...rest.filter((q) => !due.includes(q) && !isToday(q)), ...rest.filter((q) => !due.includes(q) && isToday(q))]
  chosen.push(...fill.slice(0, ROUND_LENGTH - chosen.length))

  return shuffle(chosen, rng).map((question) => ({ question, options: shuffle([...question.answers, ...question.wrong], rng) }))
}

/** Every right option and nothing else. The exams give no points for half an answer. */
export const isCorrect = (q: Question, picked: string[]) => picked.length === q.answers.length && q.answers.every((a) => picked.includes(a))

/* The game */

const XP = { right: 10, wrong: 2, round: 20 }

export type Score = { xp: number; level: number; /** XP into the level, and the XP it takes. */ into: number; size: number }

/** Worked out from the answers, so it needs no storage of its own and survives a sync. */
export function scoreOf(p: ExamProgress): Score {
  const all = Object.values(p.answers)
  const xp = sum(all.map((a) => a.right * XP.right + a.wrong * XP.wrong)) + sum(Object.values(p.days)) * XP.round
  // Level n takes 100 * n XP, so each one is a little further away than the last.
  let level = 1
  let into = xp
  while (into >= 100 * level) into -= 100 * level++
  return { xp, level, into, size: 100 * level }
}

export type Milestone = { id: string; done: number; of: number }

export function milestonesOf(p: ExamProgress, exams: Exam[], today: Day): Milestone[] {
  const right = sum(Object.values(p.answers).map((a) => a.right))
  const { best } = streakOf(p.days, today)
  const covered = Math.max(...exams.map((e) => e.questions.filter((q) => p.answers[q.id]).length / e.questions.length))
  const milestone = (id: string, done: number, of: number) => ({ id, done: Math.min(done, of), of })
  return [
    milestone('round', sum(Object.values(p.days)), 1),
    milestone('week', best, 7),
    milestone('right-100', right, 100),
    milestone('covered', Math.floor(covered * 100), 100),
    milestone('month', best, 30),
    milestone('right-500', right, 500),
  ]
}
