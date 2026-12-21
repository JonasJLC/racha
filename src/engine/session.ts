import { course, lessons, sentencesById, wordsById } from '../content/course.ts'
import type { Lesson, Sentence, Unit, Word } from '../content/types.ts'
import { gradeText, withPronounVariants, type Grade } from './grade.ts'
import { fold, isName, tileLabels, tokens } from './text.ts'

export type Rng = () => number

type Base = { /** Review items this exercise tests, as "w:<es>" or "s:<es>". */ items: string[] }
export type Exercise = Base &
  (
    | { kind: 'tip'; unit: Unit }
    | { kind: 'learn'; word: Word }
    | { kind: 'choose'; prompt: string; from: 'es' | 'en' | 'audio'; options: string[]; answer: string; es: string }
    | { kind: 'match'; pairs: Word[]; left: string[]; right: string[] }
    | { kind: 'build'; prompt: string; from: 'es' | 'en' | 'audio'; tiles: string[]; answers: string[]; solution: string; es: string }
    | { kind: 'gap'; before: string; after: string; en: string; options: string[]; answer: string; es: string }
    | { kind: 'type'; prompt: string; answers: string[]; solution: string; es: string }
  )

export type SessionOptions = { listening: boolean; rng?: Rng }

export const wordKey = (w: Word) => `w:${w.es}`
export const sentenceKey = (s: Sentence) => `s:${s.es}`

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

/** Words that are easy to mix up, so they make better wrong answers than random ones. */
const RIVALS = [
  ['un', 'una', 'el', 'la'],
  ['soy', 'eres', 'es', 'son', 'somos', 'sois', 'está'],
  ['tengo', 'tienes', 'tiene', 'tenemos', 'tenéis'],
  ['quiero', 'quieres', 'queremos', 'queréis'],
  ['voy', 'vas', 'vamos'],
  ['hablo', 'hablas'],
  ['alto', 'alta'],
  ['simpático', 'simpática'],
  ['pequeño', 'pequeña'],
  ['mi', 'tu', 'tú'],
  ['con', 'sin', 'en', 'para', 'a'],
  ['me', 'te'],
]

const FILLER = new Set(['the', 'a', 'an', 'of', 'it'])

const spanishAnswers = (s: Sentence) => unique([s.es, ...(s.altEs ?? [])].flatMap(withPronounVariants))
const englishAnswers = (s: Sentence) => [s.en, ...(s.altEn ?? [])]

/** Everything taught up to and including this lesson. */
function taughtBy(lessonId: string): Word[] {
  const at = lessons.findIndex((l) => l.id === lessonId)
  return lessons.slice(0, at + 1).flatMap((l) => l.words)
}

function chooseWord(word: Word, from: 'es' | 'en' | 'audio', pool: Word[], rng: Rng): Exercise {
  const side = from === 'en' ? 'es' : 'en'
  const wrong = unique(pool.filter((w) => w.en !== word.en && w.es !== word.es).map((w) => w[side]))
  return {
    kind: 'choose',
    prompt: from === 'en' ? word.en : word.es,
    from,
    options: shuffle([word[side], ...sample(wrong, 3, rng)], rng),
    answer: word[side],
    es: word.es,
    items: [wordKey(word)],
  }
}

function typeWord(word: Word): Exercise {
  return { kind: 'type', prompt: word.en, answers: [word.es], solution: word.es, es: word.es, items: [wordKey(word)] }
}

function matchWords(words: Word[], pool: Word[], rng: Rng): Exercise {
  const extra = sample(pool.filter((w) => !words.includes(w)), Math.max(0, 4 - words.length), rng)
  const pairs = [...sample(words, 5, rng), ...extra]
  return {
    kind: 'match',
    pairs,
    left: shuffle(pairs.map((w) => w.es), rng),
    right: shuffle(pairs.map((w) => w.en), rng),
    items: [],
  }
}

function buildSentence(s: Sentence, from: 'es' | 'en' | 'audio', pool: Word[], rng: Rng): Exercise {
  const toEnglish = from === 'es'
  const solution = toEnglish ? s.en : s.es
  const right = tileLabels(solution)
  const used = new Set(right.map((t) => t.toLowerCase()))
  const spare = unique(pool.flatMap((w) => tileLabels((toEnglish ? w.en : w.es).replace(/\(.*?\)/g, '')))).filter(
    (t) => !used.has(t.toLowerCase()) && !(toEnglish && FILLER.has(t)),
  )
  return {
    kind: 'build',
    prompt: from === 'en' ? s.en : s.es,
    from,
    tiles: shuffle([...right, ...sample(spare, right.length > 5 ? 3 : 4, rng)], rng),
    answers: toEnglish ? englishAnswers(s) : from === 'audio' ? [s.es] : spanishAnswers(s),
    solution,
    es: s.es,
    items: [sentenceKey(s)],
  }
}

function typeSentence(s: Sentence): Exercise {
  return { kind: 'type', prompt: s.en, answers: spanishAnswers(s), solution: s.es, es: s.es, items: [sentenceKey(s)] }
}

function gapSentence(s: Sentence, focus: Word[], pool: Word[], rng: Rng): Exercise {
  const inSentence = tokens(s.es).filter((t) => !isName(t))
  const known = unique(pool.flatMap((w) => tokens(w.es)))
  const accepted = spanishAnswers(s).map((a) => a.split(' '))
  const rivalsOf = (t: string) => (RIVALS.find((set) => set.includes(t)) ?? []).filter((r) => r !== t && known.includes(r))
  const fresh = new Set(focus.flatMap((w) => tokens(w.es)))
  const candidates = shuffle(inSentence, rng).sort(
    (a, b) => Number(rivalsOf(b).length > 0) - Number(rivalsOf(a).length > 0) || Number(fresh.has(b)) - Number(fresh.has(a)),
  )
  const answer = candidates[0]
  const at = tokens(s.es).indexOf(answer)
  // A wrong option must stay wrong: skip any word that would turn the sentence into another accepted answer.
  const makesRight = (t: string) => accepted.some((a) => a.length === tokens(s.es).length && a[at] === t)
  const near = rivalsOf(answer).filter((t) => !makesRight(t))
  const others = known.filter((t) => t !== answer && !near.includes(t) && !makesRight(t) && !inSentence.includes(t))
  const options = shuffle([answer, ...[...sample(near, 3, rng), ...sample(others, 3, rng)].slice(0, 3)], rng)
  const match = new RegExp(`(?<!\\p{L})${answer}(?!\\p{L})`, 'iu').exec(s.es)!
  return {
    kind: 'gap',
    before: s.es.slice(0, match.index),
    after: s.es.slice(match.index + answer.length),
    en: s.en,
    options,
    answer,
    es: s.es,
    items: [sentenceKey(s)],
  }
}

export function lessonSession(lesson: Lesson, { listening, rng = Math.random }: SessionOptions): Exercise[] {
  const pool = taughtBy(lesson.id)
  const unit = course.find((u) => u.lessons[0].id === lesson.id)
  const out: Exercise[] = unit ? [{ kind: 'tip', unit, items: [] }] : []

  for (let i = 0; i < lesson.words.length; i += 2) {
    const pair = lesson.words.slice(i, i + 2)
    out.push(...pair.map((word): Exercise => ({ kind: 'learn', word, items: [] })))
    out.push(...shuffle(pair, rng).map((w, n) => chooseWord(w, n === 1 && listening ? 'audio' : 'es', pool, rng)))
  }
  out.push(matchWords(lesson.words, pool, rng))

  const steps: ((s: Sentence) => Exercise)[] = [
    (s) => buildSentence(s, 'es', pool, rng),
    (s) => buildSentence(s, 'en', pool, rng),
    (s) => gapSentence(s, lesson.words, pool, rng),
    (s) => buildSentence(s, listening ? 'audio' : 'en', pool, rng),
    (s) => buildSentence(s, 'en', pool, rng),
    (s) => typeSentence(s),
  ]
  const picked = shuffle(lesson.sentences, rng)
  const offset = steps.length - picked.length
  picked.forEach((s, i) => out.push(steps[i < 3 ? i : i + offset](s)))
  out.push(...sample(lesson.words, 2, rng).map(typeWord))
  return out
}

/** Turns review items into exercises, harder the better they are known. */
export function reviewSession(
  items: { key: string; box: number }[],
  { listening, rng = Math.random }: SessionOptions,
): Exercise[] {
  const known = items.flatMap(({ key }) => wordsById.get(key.slice(2)) ?? [])
  const last = Math.max(
    3,
    ...items.map(({ key }) =>
      lessons.findIndex((l) => l.words.some((w) => wordKey(w) === key) || l.sentences.some((s) => sentenceKey(s) === key)),
    ),
  )
  const pool = unique([...lessons.slice(0, last + 1).flatMap((l) => l.words), ...known])
  return shuffle(items, rng).flatMap(({ key, box }): Exercise[] => {
    const id = key.slice(2)
    const word = key.startsWith('w:') ? wordsById.get(id) : undefined
    if (word) {
      if (box <= 1) return [chooseWord(word, listening && rng() < 0.5 ? 'audio' : 'es', pool, rng)]
      return [box === 2 ? chooseWord(word, 'en', pool, rng) : typeWord(word)]
    }
    const s = key.startsWith('s:') ? sentencesById.get(id) : undefined
    if (!s) return []
    if (box <= 1) return [buildSentence(s, listening && rng() < 0.5 ? 'audio' : 'es', pool, rng)]
    return [box === 2 ? buildSentence(s, 'en', pool, rng) : typeSentence(s)]
  })
}

/** The same exercise for someone who cannot listen right now: the Spanish is shown instead of played. */
export function withoutAudio(ex: Exercise): Exercise {
  if (ex.kind === 'choose' && ex.from === 'audio') return { ...ex, from: 'es' }
  if (ex.kind === 'build' && ex.from === 'audio') {
    const s = sentencesById.get(ex.es)
    if (s) return { ...ex, from: 'en', prompt: s.en, answers: spanishAnswers(s) }
  }
  return ex
}

const knownFolded = new Set([...wordsById.keys()].flatMap((es) => tokens(es).map(fold)))

export function gradeExercise(ex: Exercise, answer: string): Grade {
  switch (ex.kind) {
    case 'choose':
    case 'gap':
      return { ok: answer === ex.answer }
    case 'build':
      return { ok: gradeText(answer, ex.answers).ok }
    case 'type':
      return gradeText(answer, ex.answers, knownFolded)
    default:
      return { ok: true }
  }
}

export const solutionOf = (ex: Exercise) =>
  ex.kind === 'choose' ? ex.answer : ex.kind === 'build' || ex.kind === 'type' ? ex.solution : ex.kind === 'gap' ? ex.es : ''
