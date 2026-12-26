import { lessons } from '../content/course.ts'
import { levelOf, type Day, type Progress } from '../engine/progress.ts'
import { upcoming } from '../engine/session.ts'
import { plural } from './plural.ts'

/** What the next round will hold, in words. */
export function outlook(p: Progress, today: Day): string {
  const { due, fresh } = upcoming(p, today)
  const parts = [due.length && `${due.length} til gentagelse`, fresh.length && plural(fresh.length, 'nyt ord', 'nye ord')].filter(Boolean)
  return parts.join(' og ') || 'Lyt, tal og genopfrisk det sværeste'
}

/** Where in the course the learner is. */
export function levelText(p: Progress): string {
  const level = levelOf(p)
  return level ? `Niveau ${level.number} af ${lessons.length}: ${level.title}` : `Alle ${lessons.length} niveauer er klaret`
}
