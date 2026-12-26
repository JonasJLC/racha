import { isWeaker, mergeDays, schedule, type Day, type Item } from './progress.ts'
import { areDays, isCount, isItem, isMap } from './validate.ts'

/** What is known about one exam question. Its reviews are scheduled like the Spanish words. */
export type Answer = Item & {
  /** Every answer given, counted. */
  right: number
  wrong: number
  /** Whether the very first answer was right, before the explanation had been read. */
  first: boolean
  /** Whether it is known now. A miss clears it until it is answered right on a later day. */
  ok: boolean
}

export type ExamProgress = {
  /** Finished rounds per day, for all exams together. */
  days: Record<Day, number>
  answers: Record<string, Answer>
}

export const emptyExams = (): ExamProgress => ({ days: {}, answers: {} })

export function recordAnswer(p: ExamProgress, id: string, isRight: boolean, today: Day): ExamProgress {
  const before = p.answers[id] as Answer | undefined
  const item = schedule(before, isRight ? 'good' : 'again', today)
  const answer: Answer = {
    s: item.s, d: item.d, since: item.since, last: item.last, due: item.due,
    right: (before?.right ?? 0) + (isRight ? 1 : 0),
    wrong: (before?.wrong ?? 0) + (isRight ? 0 : 1),
    first: before?.first ?? isRight,
    // Right just after reading the explanation proves nothing: `schedule` ignores it, and so does this.
    ok: item === before ? before.ok : isRight,
  }
  return { ...p, answers: { ...p.answers, [id]: answer } }
}

export const finishRound = (p: ExamProgress, today: Day): ExamProgress => ({ ...p, days: { ...p.days, [today]: (p.days[today] ?? 0) + 1 } })

/** Whether a says more about the present than b. The counts have no say: they are merged on their own, so the order would matter. */
function isNewer(a: Answer, b: Answer) {
  if (a.last !== b.last) return a.last > b.last
  if (a.ok !== b.ok) return !a.ok
  return a.due === b.due && a.s === b.s ? a.d > b.d : isWeaker(a, b)
}

/** Two copies of the same question. The counts are not added up, or syncing twice would count twice. */
function mergeAnswer(a: Answer, b: Answer): Answer {
  const since = a.since < b.since ? a.since : b.since
  return {
    ...(isNewer(a, b) ? a : b),
    since,
    right: Math.max(a.right, b.right),
    wrong: Math.max(a.wrong, b.wrong),
    first: (a.since > since || a.first) && (b.since > since || b.first),
  }
}

/** counts: whether practice from the older copy on a given day still counts, as in `mergeProgress`. */
export function mergeExams(newer: ExamProgress, older: ExamProgress, counts: (day: Day) => boolean): ExamProgress {
  const answers = { ...newer.answers }
  for (const [id, answer] of Object.entries(older.answers)) {
    if (counts(answer.last)) answers[id] = answers[id] ? mergeAnswer(answers[id], answer) : answer
  }
  return { days: mergeDays(newer.days, older.days, counts), answers }
}

const isAnswer = (a: unknown) => isItem(a) && isCount(a.right) && isCount(a.wrong) && typeof a.first === 'boolean' && typeof a.ok === 'boolean'

export function parseExams(value: unknown): ExamProgress | null {
  if (!isMap(value) || !areDays(value.days) || !isMap(value.answers)) return null
  if (!Object.values(value.answers).every(isAnswer)) return null
  return { days: value.days, answers: value.answers } as ExamProgress
}
