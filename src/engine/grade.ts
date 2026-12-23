import { fold, normalize } from './text.ts'

export type Note = 'accent' | 'typo'
export type Grade = { ok: boolean; note?: Note }

const DROPPABLE = ['yo', 'tú', 'nosotros', 'vosotros']
const PRONOUN_OF: Record<string, string> = {
  ...Object.fromEntries(
    ['soy', 'tengo', 'quiero', 'voy', 'hablo', 'como', 'bebo', 'trabajo', 'vivo', 'estudio', 'busco', 'necesito', 'puedo', 'estoy', 'entiendo'].map((v) => [v, 'yo']),
  ),
  ...Object.fromEntries(['eres', 'tienes', 'quieres', 'vas', 'hablas'].map((v) => [v, 'tú'])),
  ...Object.fromEntries(['somos', 'vamos', 'queremos', 'tenemos'].map((v) => [v, 'nosotros'])),
  ...Object.fromEntries(['sois', 'queréis', 'tenéis'].map((v) => [v, 'vosotros'])),
}

/** Spanish may drop the subject pronoun, so "Eres alto" and "Tú eres alto" are both right. */
export function withPronounVariants(answer: string): string[] {
  const words = normalize(answer).split(' ')
  const out = [words.join(' ')]
  if (words.some((x) => DROPPABLE.includes(x))) {
    out.push(words.filter((x) => !DROPPABLE.includes(x)).join(' '))
    return out
  }
  const me = words.findIndex((x, i) => x === 'me' && words[i + 1] === 'llamo')
  let at = me >= 0 ? me : words.findIndex((x) => x in PRONOUN_OF)
  if (at < 0) return out
  const pronoun = me >= 0 ? 'yo' : PRONOUN_OF[words[at]]
  if (words[at - 1] === 'no') at -= 1
  out.push([...words.slice(0, at), pronoun, ...words.slice(at)].join(' '))
  return out
}

/** True for exactly one inserted, missing, changed or swapped letter. */
function oneSlip(a: string, b: string): boolean {
  if (a === b) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  const restA = a.slice(i)
  const restB = b.slice(i)
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  )
}

/**
 * A slip is forgiven only in a word of four letters or more, and never in its ending:
 * the ending carries gender and person (alto/alta, hablo/habla), which is what is being learned.
 */
function isTypo(input: string, answer: string, knownWords: Set<string>): boolean {
  const a = input.split(' ')
  const b = answer.split(' ')
  if (a.length !== b.length) return false
  const wrong = b.flatMap((word, i) => (word === a[i] ? [] : [i]))
  if (wrong.length !== 1) return false
  const typed = a[wrong[0]]
  const wanted = b[wrong[0]]
  return wanted.length >= 4 && typed.at(-1) === wanted.at(-1) && !knownWords.has(typed) && oneSlip(typed, wanted)
}

/** knownWords holds folded words the learner knows: typing another real word is a mistake, not a typo. */
export function gradeText(input: string, answers: string[], knownWords: Set<string> = new Set()): Grade {
  const typed = normalize(input)
  const accepted = answers.map(normalize)
  if (!typed) return { ok: false }
  if (accepted.includes(typed)) return { ok: true }
  const folded = fold(typed)
  if (accepted.some((a) => fold(a) === folded)) return { ok: true, note: 'accent' }
  if (accepted.some((a) => isTypo(folded, fold(a), knownWords))) return { ok: true, note: 'typo' }
  return { ok: false }
}
