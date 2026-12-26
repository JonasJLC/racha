import { expect, test } from 'vitest'
import { sentences, words } from '../content/course.ts'
import { addDays, emptyProgress, finishSession, sentenceKey, wordKey, type Progress, type Rating } from './progress.ts'
import {
  dailySession,
  gradeExercise,
  listenTo,
  nextStep,
  ratingOf,
  solutionOf,
  typeItem,
  withoutAudio,
  type Exercise,
  type SessionPlan,
} from './session.ts'

const TODAY = '2026-12-21'

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

/** Plain checks rather than expect(): this runs on thousands of exercises. */
function must(ok: boolean, why: string, ex: Exercise) {
  if (!ok) throw new Error(`${why}: ${JSON.stringify(ex)}`)
}

/** Every exercise must be solvable with what is on screen, and have exactly one right option. */
function check(ex: Exercise) {
  if (ex.kind === 'choose') {
    must(new Set(ex.options).size === 4, 'needs four different options', ex)
    const right = ex.options.filter((o) => gradeExercise(ex, o).ok)
    must(right.length === 1 && right[0] === ex.answer, 'needs exactly one right option', ex)
    must(ex.options.every((o) => o === ex.answer || !!gradeExercise(ex, o).why), 'a wrong option has no explanation', ex)
  }
  if (ex.kind === 'build') {
    const tiles = ex.tiles.map((t) => t.toLowerCase())
    for (const word of ex.solution.toLowerCase().replace(/[¿?¡!.,]/g, '').split(' ')) {
      const at = tiles.indexOf(word)
      must(at >= 0, `tile "${word}" is missing`, ex)
      tiles.splice(at, 1)
    }
  }
  if (ex.kind === 'build' || ex.kind === 'type') {
    const grade = gradeExercise(ex, solutionOf(ex))
    must(grade.ok && !grade.note, 'its own solution is not accepted', ex)
    must(!!gradeExercise(ex, 'xyz').why, 'a wrong answer has no explanation', ex)
  }
}

const phases = (plan: SessionPlan) => plan.steps.map((s) => s.phase)
const count = (plan: SessionPlan, phase: string) => phases(plan).filter((p) => p === phase).length
/** Progress with the first n words practised so long ago that all are due. */
const withDue = (n: number): Progress =>
  finishSession(emptyProgress(), Object.fromEntries(words.slice(0, n).map((w) => [wordKey(w.es), 'good'] as [string, Rating])), addDays(TODAY, -30))

test('every word and sentence can be reviewed and listened to', () => {
  for (const w of words) check(typeItem(wordKey(w.es))!)
  for (const s of sentences) {
    check(typeItem(sentenceKey(s.es))!)
    const heard = listenTo(s, words, seeded(7))
    check(heard)
    check(withoutAudio(heard))
  }
  expect(typeItem('w:gone')).toBeUndefined()
})

test('a whole course of daily sessions is solvable, and meets every word', () => {
  let p = emptyProgress()
  let day = TODAY
  for (let i = 0; i < words.length; i++, day = addDays(day, 1)) {
    const plan = dailySession(p, day, { listening: i % 2 === 0, rng: seeded(i + 1) })
    const results: Record<string, Rating> = {}
    for (const { ex } of plan.steps) {
      check(ex)
      if (i % 2) must(!('from' in ex) || ex.from !== 'audio', 'still needs audio', ex)
      // Every tenth review is missed.
      for (const key of ex.items) results[key] = (i + Object.keys(results).length) % 10 ? 'good' : 'again'
    }
    p = finishSession(p, results, day)
  }
  expect(words.filter((w) => !p.items[wordKey(w.es)])).toEqual([])
})

test('the first day has new words, listening and speaking, and no reviews', () => {
  const plan = dailySession(emptyProgress(), TODAY, { listening: true, rng: seeded(1) })
  expect(plan.steps.map((s) => s.ex.kind)).toEqual(['tip', 'learn', 'learn', 'learn', 'choose', 'choose', 'choose', 'build', 'speak'])
})

test('reviews are typed, and new words are skipped when more is due than fits', () => {
  const calm = dailySession(withDue(9), TODAY, { listening: true, rng: seeded(1) })
  expect([count(calm, 'review'), count(calm, 'new') > 0]).toEqual([9, true])
  const crowded = dailySession(withDue(30), TODAY, { listening: true, rng: seeded(1) })
  expect([count(crowded, 'review'), count(crowded, 'new'), crowded.ends.review]).toEqual([13, 0, 135])
  expect(crowded.steps.filter((s) => s.phase === 'review').every((s) => s.ex.kind === 'type')).toBe(true)
})

/** Plays every step of a round, all answered right. */
const playRight = (p: Progress, plan: SessionPlan) =>
  finishSession(p, Object.fromEntries(plan.steps.flatMap((s) => s.ex.items.map((key) => [key, 'good'] as [string, Rating]))), TODAY)
const typed = (plan: SessionPlan, kind: 'w:' | 's:') =>
  plan.steps.filter((s) => s.phase === 'review').flatMap((s) => s.ex.items.filter((key) => key.startsWith(kind)))
const learnt = (plan: SessionPlan) => plan.steps.flatMap(({ ex }) => (ex.kind === 'learn' ? [ex.word.es] : []))

test('every extra round the same day brings new words, asks for the latest in writing, and adds a sentence', () => {
  let p = emptyProgress()
  let before: string[] = []
  for (let round = 0; round < 8; round++) {
    const plan = dailySession(p, TODAY, { listening: true, rng: seeded(round + 1) })
    plan.steps.forEach((s) => check(s.ex))
    expect(learnt(plan)).toEqual(words.slice(round * 3, round * 3 + 3).map((w) => w.es))
    expect(typed(plan, 'w:').sort()).toEqual(before.map(wordKey).sort())
    // The first words only make up a few sentences.
    if (round > 1) expect(typed(plan, 's:')).toHaveLength(Math.min(round + 1, 6))
    before = learnt(plan)
    p = playRight(p, plan)
  }
})

test('an extra round takes the reviews that are still due first', () => {
  const p = withDue(30)
  const first = dailySession(p, TODAY, { listening: true, rng: seeded(1) })
  const second = dailySession(playRight(p, first), TODAY, { listening: true, rng: seeded(2) })
  expect(count(second, 'review')).toBe(13)
  expect(typed(second, 'w:').filter((key) => typed(first, 'w:').includes(key))).toEqual([])
})

test('with every word met and nothing due, a round still has reviews', () => {
  const p = finishSession(emptyProgress(), Object.fromEntries(words.map((w) => [wordKey(w.es), 'good'] as [string, Rating])), TODAY)
  const plan = dailySession(p, TODAY, { listening: true, rng: seeded(1) })
  expect([count(plan, 'review'), count(plan, 'new'), typed(plan, 's:').length]).toEqual([9, 0, 2])
})

/** Plays a plan with fixed seconds per typed answer and per other step, and returns the steps shown. */
function play(plan: SessionPlan, typing: number, other: number) {
  const shown: number[] = []
  let seconds = 0
  for (let at = nextStep(plan, shown, 0); at !== null; at = nextStep(plan, shown, seconds)) {
    shown.push(at)
    seconds += plan.steps[at].ex.kind === 'type' ? typing : other
  }
  return shown.map((i) => plan.steps[i])
}

test('the session ends at three minutes, with the exercise on screen as the last', () => {
  const plan = dailySession(withDue(30), TODAY, { listening: true, rng: seeded(1) })
  expect(nextStep(plan, [0], 179)).not.toBeNull()
  expect(nextStep(plan, [0], 180)).toBeNull()
})

test('slow answers give way to the next phase, and new words are tested only when shown', () => {
  const plan = dailySession(withDue(9), TODAY, { listening: true, rng: seeded(1) })
  expect(play(plan, 5, 5)).toHaveLength(plan.steps.length)
  const slow = play(plan, 20, 15)
  expect(slow.filter((s) => s.phase === 'review')).toHaveLength(5)
  const kinds = slow.map((s) => s.ex)
  const learned = kinds.flatMap((ex) => (ex.kind === 'learn' ? [ex.word.es] : []))
  const tested = kinds.flatMap((ex) => (ex.kind === 'choose' ? [ex.es] : []))
  expect(learned.length).toBeGreaterThan(0)
  expect(tested.every((es) => learned.includes(es))).toBe(true)
  expect(slow.at(-1)!.phase).toBe('speak')
})

test('a miss is again, a slip is hard, a clean answer is good', () => {
  expect([{ ok: false }, { ok: true, note: 'accent' as const }, { ok: true, note: 'typo' as const }, { ok: true }].map(ratingOf)).toEqual(['again', 'hard', 'hard', 'good'])
})
