import { useRef } from 'react'
import { TipBody } from '../components/Exercise.tsx'
import { Chevron } from '../components/icons.tsx'
import { Tile } from '../components/Tile.tsx'
import { course } from '../content/course.ts'
import type { Unit } from '../content/types.ts'
import { addDays, bestStreak, currentStreak, dueItems, nextLesson, weekday, type Day, type Progress } from '../engine/progress.ts'
import { isIPhone, isStandalone } from '../lib/platform.ts'
import { useStore } from '../lib/store.ts'
import { useToday } from '../lib/today.ts'

const WEEKS = 4
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function Wall({ days, today, fresh }: { days: Progress['days']; today: Day; fresh?: boolean }) {
  const start = addDays(today, -weekday(today) - 7 * (WEEKS - 1))
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i))
  const laid = cells.filter((d) => days[d]).length
  return (
    <div className="wall" role="img" aria-label={`Practised on ${plural(laid, 'day')} in the last four weeks`}>
      {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
        <span key={d} className="weekday">{d}</span>
      ))}
      {cells.map((d) => (
        <span key={d} className={fresh && d === today ? 'cell fresh' : 'cell'}>
          <Tile state={days[d] ? 'laid' : d === today ? 'today' : d < today ? 'missed' : 'ahead'} />
        </span>
      ))}
    </div>
  )
}

function headline(days: Progress['days'], today: Day): [string, string] {
  const streak = currentStreak(days, today)
  const best = bestStreak(days)
  if (!best) return ['Lay your first tile', 'One lesson a day adds a tile. Days in a row join into a pattern.']
  if (!streak) return ['Start a new streak', `Your best is ${plural(best, 'day')} in a row.`]
  const title = streak === 1 ? '1 day' : `${streak} days in a row`
  if (days[today]) return [title, best > streak ? `Today is done. Your best is ${plural(best, 'day')}.` : 'Today is done, and this is your best yet.']
  return [title, `Practise today to make it ${streak + 1}.`]
}

type Props = { onLesson: (id: string) => void; onReview: () => void; update?: () => void }

export function Home({ onLesson, onReview, update }: Props) {
  const { progress } = useStore()
  const today = useToday()
  const [title, line] = headline(progress.days, today)
  const next = nextLesson(progress)
  const unit = course.find((u) => u.lessons.some((l) => l.id === next?.id))
  const due = dueItems(progress, today).length

  return (
    <main className="screen">
      <p className="wordmark">racha</p>
      {isIPhone() && !isStandalone() && (
        <p className="notice">
          Add racha to your Home Screen before you start: tap Share, then Add to Home Screen. Progress made here in the browser does not follow you there.
        </p>
      )}
      {update && (
        <button type="button" className="notice" onClick={update}>
          A new version is ready. Tap to update.
        </button>
      )}
      <h1>{title}</h1>
      <p className="lead">{line}</p>
      <Wall days={progress.days} today={today} />

      {next && unit ? (
        <button type="button" className="primary tall" onClick={() => onLesson(next.id)}>
          <span>{Object.keys(progress.done).length ? 'Next lesson' : 'Start'}: {next.title}</span>
        </button>
      ) : (
        <p className="lead">You have finished every lesson. Reviews keep it fresh.</p>
      )}
      {due > 0 && (
        <button type="button" className="secondary tall" onClick={onReview}>
          Review ({due} due)
        </button>
      )}

      <section className="course" aria-label="Course">
        {course.map((u) => (
          <UnitBlock key={u.id} unit={u} progress={progress} current={u === unit} nextId={next?.id} onLesson={onLesson} />
        ))}
      </section>
    </main>
  )
}

function UnitBlock({ unit, progress, current, nextId, onLesson }: { unit: Unit; progress: Progress; current: boolean; nextId?: string; onLesson: (id: string) => void }) {
  const tip = useRef<HTMLDialogElement>(null)
  const done = unit.lessons.filter((l) => progress.done[l.id]).length
  return (
    <details open={current}>
      <summary>
        <span>
          <h2>{unit.title}</h2>
          <span className="sub" lang="es">{unit.es}</span>
        </span>
        <span className="count">{done} of {unit.lessons.length}</span>
        <Chevron size={18} />
      </summary>
      <ul>
        {unit.lessons.map((l) => {
          const isDone = !!progress.done[l.id]
          const open = isDone || l.id === nextId
          return (
            <li key={l.id}>
              <button type="button" disabled={!open} onClick={() => onLesson(l.id)}>
                <span className="mini"><Tile state={isDone ? 'laid' : open ? 'today' : 'missed'} /></span>
                <span>{l.title}</span>
                <span className="count">{isDone ? 'Repeat' : open ? 'Next' : 'Locked'}</span>
              </button>
            </li>
          )
        })}
        <li>
          <button type="button" className="tip-link" onClick={() => tip.current?.showModal()}>
            Tip: {unit.tip.title}
          </button>
        </li>
      </ul>
      <dialog ref={tip} aria-label={unit.tip.title}>
        <h2>{unit.tip.title}</h2>
        <TipBody lines={unit.tip.body} />
        <button type="button" className="primary" onClick={() => tip.current?.close()}>
          Close
        </button>
      </dialog>
    </details>
  )
}
