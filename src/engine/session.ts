import { course, lessons, sentences, sentencesById, words, wordsById } from '../content/course.ts'
import type { Sentence, Unit, Word } from '../content/types.ts'
import { explainText, meaningOf } from './explain.ts'
import { gradeText, withPronounVariants, type Grade } from './grade.ts'
import { dueItems, NEW_PER_ROUND, newWords, sentenceKey, weakestItems, wordKey, type Day, type Progress, type Rating } from './progress.ts'
import { fold, isName, singulars, tileLabels, tokens } from './text.ts'

export type Rng = () => number

type Base = { /** Review items this exercise tests, as "w:<es>" or "s:<es>". */ items: string[] }
export type Exercise = Base &
  (
    | { kind: 'tip'; unit: Unit }
    | { kind: 'learn'; word: Word; example?: Sentence }
    | { kind: 'choose'; from: 'es' | 'audio'; options: string[]; answer: string; es: string }
    | { kind: 'build'; prompt: string; from: 'da' | 'audio'; tiles: string[]; answers: string[]; solution: string; es: string }
    | { kind: 'type'; prompt: string; answers: string[]; solution: string; es: string }
    | { kind: 'speak'; es: string; da: string }
  )

export type Phase = 'review' | 'new' | 'listen' | 'speak'
export type Step = { phase: Phase; ex: Exercise }
export type SessionPlan = {
  steps: Step[]
  /** Seconds into the session after which no further step of a phase is started. */
  ends: Record<Phase, number>
}

/** After this many seconds the exercise on screen is the last one. */
export const SESSION_SECONDS = 180
const SECONDS = { review: 90, new: 45, listen: 20 }
/** A typed answer takes about ten seconds, reading the verdict included. */
const REVIEW_SECONDS = 10
/** Kept free for testing each new word that has been shown. */
const TEST_SECONDS = 5
const REVIEWS = SECONDS.review / REVIEW_SECONDS
/** In an extra round, the sentences to write are drawn from this many of the latest the learner can understand. */
const LATEST_SENTENCES = 12
const MAX_WRITTEN = 6
/** With every word met and nothing due, the reviews are drawn from this many of the shakiest items. */
const SHAKIEST = 30

function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const sample = <T>(list: readonly T[], n: number, rng: Rng) => shuffle(list, rng).slice(0, n)
const unique = <T>(list: T[]) => [...new Set(list)]

const spanishAnswers = (s: Sentence) => unique([s.es, ...(s.altEs ?? [])].flatMap(withPronounVariants))
const lessonIndex = (w: Word) => lessons.findIndex((l) => l.words.includes(w))

const tokensOf = (list: Word[]) => new Set(list.flatMap((w) => tokens(w.es)))
const unknownIn = (s: Sentence, known: Set<string>) =>
  tokens(s.es).filter((t) => !isName(t) && !singulars(t).some((x) => known.has(x))).length

const uses = (s: Sentence, word: Word) => {
  const inSentence = new Set(tokens(s.es).flatMap(singulars))
  // The article may change (el café, un café), so for nouns only the noun itself has to be there.
  return tokens(word.es.replace(/^(el|la|los|las) /, '')).every((t) => inSentence.has(t))
}

/** The sentence that shows a word with the fewest other unknown words. */
export function exampleFor(word: Word, known: Set<string>): Sentence | undefined {
  const fits = sentences.filter((s) => uses(s, word))
  return fits.sort((a, b) => unknownIn(a, known) - unknownIn(b, known) || a.es.length - b.es.length)[0]
}

function chooseWord(word: Word, from: 'es' | 'audio', rng: Rng): Exercise {
  // Wrong answers come from what has been met by then, so they are never strange words.
  const pool = lessons.slice(0, lessonIndex(word) + 1).flatMap((l) => l.words)
  const wrong = pool.filter((w) => w !== word).map((w) => w.da)
  return {
    kind: 'choose',
    from,
    options: shuffle([word.da, ...sample(wrong, 3, rng)], rng),
    answer: word.da,
    es: word.es,
    items: [wordKey(word.es)],
  }
}

export function typeItem(key: string): Exercise | undefined {
  const id = key.slice(2)
  const word = key.startsWith('w:') ? wordsById.get(id) : undefined
  if (word) return { kind: 'type', prompt: word.da, answers: [word.es], solution: word.es, es: word.es, items: [key] }
  const s = key.startsWith('s:') ? sentencesById.get(id) : undefined
  return s && { kind: 'type', prompt: s.da, answers: spanishAnswers(s), solution: s.es, es: s.es, items: [key] }
}

export function listenTo(s: Sentence, pool: Word[], rng: Rng): Exercise {
  const right = tileLabels(s.es)
  const used = new Set(right.map((t) => t.toLowerCase()))
  const spare = unique(pool.flatMap((w) => tileLabels(w.es))).filter((t) => !used.has(t.toLowerCase()))
  return {
    kind: 'build',
    prompt: s.es,
    from: 'audio',
    tiles: shuffle([...right, ...sample(spare, 3, rng)], rng),
    answers: [s.es],
    solution: s.es,
    es: s.es,
    items: [sentenceKey(s.es)],
  }
}

export type SessionOptions = { listening: boolean; rng?: Rng }

/** What the next round holds. When more reviews are due than fit, they take over the time for new words. */
export function upcoming(p: Progress, today: Day) {
  const due = dueItems(p, today)
  const crowded = due.length > REVIEWS
  return { due, crowded, fresh: crowded ? [] : newWords(p) }
}

/**
 * Fills the time that due reviews leave free. An extra round the same day is harder than the one before:
 * the latest words now have to be written, followed by whole sentences, one more for each round.
 */
function extraReviews(p: Progress, today: Day, met: Word[], rng: Rng): string[] {
  const { due, fresh } = upcoming(p, today)
  const room = Math.max(0, REVIEWS - due.length)
  const rounds = p.days[today] ?? 0
  const known = tokensOf(met)
  const written = rounds
    ? sample(
        sentences.filter((s) => unknownIn(s, known) === 0 && !due.includes(sentenceKey(s.es))).slice(-LATEST_SENTENCES),
        Math.min(rounds + 1, MAX_WRITTEN, room),
        rng,
      ).map((s) => sentenceKey(s.es))
    : []
  const isFree = (key: string) => !due.includes(key) && !written.includes(key)
  const latest = rounds ? shuffle(met.slice(-NEW_PER_ROUND), rng).map((w) => wordKey(w.es)) : []
  const others = fresh.length || due.length ? latest : sample(weakestItems(p).filter(isFree).slice(0, SHAKIEST), room, rng)
  return [...others.filter(isFree).slice(0, room - written.length), ...written]
}

/** One round: review, new words, listening and speaking. */
export function dailySession(p: Progress, today: Day, { listening, rng = Math.random }: SessionOptions): SessionPlan {
  const { due, crowded, fresh } = upcoming(p, today)
  const reviewSeconds = SECONDS.review + (crowded ? SECONDS.new : 0)
  const met = words.filter((w) => p.items[wordKey(w.es)])
  const reviews = [
    ...shuffle(due.slice(0, Math.floor(reviewSeconds / REVIEW_SECONDS)), rng),
    ...extraReviews(p, today, met, rng),
  ]

  const steps: Step[] = reviews.flatMap((key) => typeItem(key) ?? []).map((ex) => ({ phase: 'review', ex }))
  const add = (phase: Phase, ...list: Exercise[]) => steps.push(...list.map((ex) => ({ phase, ex })))

  const pool = [...met, ...fresh]
  const known = tokensOf(pool)
  for (const word of fresh) {
    const unit = course.find((u) => u.lessons[0].words[0] === word)
    if (unit) add('new', { kind: 'tip', unit, items: [] })
    add('new', { kind: 'learn', word, example: exampleFor(word, known), items: [] })
  }
  add('new', ...shuffle(fresh, rng).map((w, i) => chooseWord(w, listening && i % 2 === 1 ? 'audio' : 'es', rng)))

  // Sentences the learner can understand: not one already written in this round if it can be helped, then the new words first.
  const isWritten = (s: Sentence) => Number(reviews.includes(sentenceKey(s.es)))
  const usesFresh = (s: Sentence) => Number(fresh.some((w) => uses(s, w)))
  const ready = shuffle(sentences.filter((s) => unknownIn(s, known) === 0), rng).sort(
    (a, b) => isWritten(a) - isWritten(b) || usesFresh(b) - usesFresh(a),
  )
  const [toHear, toSay = toHear] = ready
  if (toHear) {
    const ex = listenTo(toHear, pool, rng)
    add('listen', listening ? ex : withoutAudio(ex))
    add('speak', { kind: 'speak', es: toSay.es, da: toSay.da, items: [] })
  }

  const newEnds = SECONDS.review + SECONDS.new
  return { steps, ends: { review: reviewSeconds, new: newEnds, listen: newEnds + SECONDS.listen, speak: SESSION_SECONDS } }
}

/**
 * The step after the last one shown, or null when the session is over.
 * A phase that has used up its time gives way to the next, so slow typing never costs all the listening and speaking.
 */
export function nextStep({ steps, ends }: SessionPlan, shown: number[], seconds: number): number | null {
  if (seconds >= SESSION_SECONDS) return null
  const learned = new Set(shown.map((i) => steps[i].ex).flatMap((ex) => (ex.kind === 'learn' ? [ex.word.es] : [])))
  for (let i = (shown.at(-1) ?? -1) + 1; i < steps.length; i++) {
    const { phase, ex } = steps[i]
    // A new word is tested if, and only if, it has been shown, so it is shown only with time left for the test.
    if (ex.kind === 'choose') {
      if (learned.has(ex.es)) return i
    } else if (seconds + (ex.kind === 'learn' ? (learned.size + 1) * TEST_SECONDS : 0) < ends[phase]) return i
  }
  return null
}

/** The same exercise for someone who cannot listen right now: it is shown instead of played. */
export function withoutAudio(ex: Exercise): Exercise {
  if (ex.kind === 'choose') return { ...ex, from: 'es' }
  if (ex.kind === 'build') {
    const s = sentencesById.get(ex.es)
    if (s) return { ...ex, from: 'da', prompt: s.da, answers: spanishAnswers(s) }
  }
  return ex
}

const knownFolded = new Set(words.flatMap((w) => tokens(w.es).map(fold)))

export const isGraded = (ex: Exercise) => ex.kind === 'choose' || ex.kind === 'build' || ex.kind === 'type'

export type Verdict = Grade & { /** One short Danish explanation of a wrong answer. */ why?: string }

export function gradeExercise(ex: Exercise, answer: string): Verdict {
  if (ex.kind === 'choose') return answer === ex.answer ? { ok: true } : { ok: false, why: meaningOf(answer) }
  if (ex.kind !== 'build' && ex.kind !== 'type') return { ok: true }
  // Tiles are ready-made words, so there is no such thing as a typo in them.
  const grade = ex.kind === 'build' ? { ok: gradeText(answer, ex.answers).ok } : gradeText(answer, ex.answers, knownFolded)
  return grade.ok ? grade : { ok: false, why: explainText(answer, ex.answers) }
}

export const ratingOf = (g: Grade): Rating => (!g.ok ? 'again' : g.note ? 'hard' : 'good')

export const solutionOf = (ex: Exercise) =>
  ex.kind === 'choose' ? ex.answer : ex.kind === 'build' || ex.kind === 'type' ? ex.solution : ''
