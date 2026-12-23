import { words } from '../content/course.ts'
import { fold, normalize, tokens } from './text.ts'

const ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una'])
const byDanish = new Map(words.map((w) => [w.da, w.es]))
const bySpanish = new Map(words.map((w) => [fold(normalize(w.es)), w]))
const quote = (list: string[]) => `“${list.join(' ')}”`

/** What a wrongly chosen Danish word would have been in Spanish. */
export function meaningOf(da: string): string | undefined {
  const es = byDanish.get(da)
  return es && `“${da}” hedder “${es}”.`
}

/** Letters to insert, remove or change to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]))
    row = next
  }
  return row[b.length]
}

/** What is left of a when every word of b has been taken out once. */
function without(a: string[], b: string[]): string[] {
  const rest = [...b]
  return a.filter((word) => {
    const at = rest.indexOf(word)
    if (at >= 0) rest.splice(at, 1)
    return at < 0
  })
}

const isSubsequence = (short: string[], long: string[]) => {
  let at = 0
  for (const word of long) if (word === short[at]) at++
  return at === short.length
}

/** Compares without accents, but shows both words the way they were written. */
function explainWord(typedShown: string, wantedShown: string): string {
  const [typed, wanted] = [typedShown, wantedShown].map(fold)
  if (ARTICLES.has(typed) && ARTICLES.has(wanted)) return `Forkert artikel: her skal der stå “${wantedShown}”.`
  let shared = 0
  while (shared < typed.length && typed[shared] === wanted[shared]) shared++
  if (shared >= 2 && shared >= wanted.length - 3 && shared >= typed.length - 3 && typed.at(-1) !== wanted.at(-1))
    return `Forkert endelse: “${typedShown}” skal være “${wantedShown}”.`
  const other = bySpanish.get(typed)
  if (other) return `Forkert ord: “${other.es}” betyder “${other.da}”.`
  if (distance(typed, wanted) * 2 < wanted.length) return `Stavefejl: “${typedShown}” skal være “${wantedShown}”.`
  return `Forkert ord: “${typedShown}” skal være “${wantedShown}”.`
}

/** The most useful single thing to say about a wrong answer, measured against the accepted answer closest to it. */
export function explainText(input: string, answers: string[]): string {
  // Accents are forgiven elsewhere, so they must not be what is explained here.
  const typedShown = tokens(input)
  const typed = typedShown.map(fold)
  const [wantedShown] = answers
    .map(tokens)
    .sort((a, b) => cost(typed, a.map(fold)) - cost(typed, b.map(fold)))
  const wanted = wantedShown.map(fold)
  const missing = without(wanted, typed)
  const extra = without(typed, wanted)
  const asWanted = (folded: string) => wantedShown[wanted.indexOf(folded)]
  const asTyped = (folded: string) => typedShown[typed.indexOf(folded)]

  if (!missing.length && !extra.length) return 'De rigtige ord, men i forkert rækkefølge.'
  if (!extra.length && isSubsequence(typed, wanted)) return `Der mangler ${quote(missing.map(asWanted))}.`
  if (!missing.length && isSubsequence(wanted, typed)) return `${quote(extra.map(asTyped))} skal ikke med.`
  if (missing.length === 1 && extra.length === 1) return explainWord(asTyped(extra[0]), asWanted(missing[0]))
  const other = bySpanish.get(typed.join(' '))
  if (other) return `“${other.es}” betyder “${other.da}”.`
  return 'Det passer ikke helt. Sammenlign med svaret.'
}

const cost = (typed: string[], wanted: string[]) =>
  without(wanted, typed).length + without(typed, wanted).length + distance(typed.join(' '), wanted.join(' ')) / 100
