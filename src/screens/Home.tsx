import { Tile } from '../components/Tile.tsx'
import { addDays, dueItems, newWords, streakOf, weekday, type Day, type Progress } from '../engine/progress.ts'
import { isIPhone, isStandalone } from '../lib/platform.ts'
import { plural } from '../lib/plural.ts'
import { useStore } from '../lib/store.ts'
import { useToday } from '../lib/today.ts'

const WEEKS = 4
const inDays = (n: number) => plural(n, 'dag', 'dage')

export function Wall({ days, today, fresh }: { days: Progress['days']; today: Day; fresh?: boolean }) {
  const start = addDays(today, -weekday(today) - 7 * (WEEKS - 1))
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i))
  const { frozen } = streakOf(days, today)
  const laid = cells.filter((d) => days[d]).length
  const saved = cells.filter((d) => frozen.has(d)).length
  const label = `Øvet ${inDays(laid)} de seneste fire uger${saved ? `, og ${inDays(saved)} reddet af en frysning` : ''}`
  return (
    <div className="wall" role="img" aria-label={label}>
      {['M', 'T', 'O', 'T', 'F', 'L', 'S'].map((d, i) => (
        <span key={i} className="weekday">{d}</span>
      ))}
      {cells.map((d) => (
        <span key={d} className={fresh && d === today ? 'cell fresh' : 'cell'}>
          <Tile state={days[d] ? 'laid' : frozen.has(d) ? 'frozen' : d === today ? 'today' : d < today ? 'missed' : 'ahead'} />
        </span>
      ))}
    </div>
  )
}

function headline(days: Progress['days'], today: Day): [string, string] {
  const { current, best, frozen } = streakOf(days, today)
  if (!best) return ['Læg din første flise', 'Tre minutter om dagen giver en flise. Dage i træk samler sig til et mønster.']
  if (!current) return ['Begynd en ny stime', `Din bedste er ${inDays(best)} i træk.`]
  const title = current === 1 ? '1 dag' : `${current} dage i træk`
  if (days[today]) return [title, best > current ? `I dag er klaret. Din bedste er ${inDays(best)}.` : 'I dag er klaret, og det er din bedste stime hidtil.']
  if (frozen.has(addDays(today, -1))) return [title, `En frysning reddede din stime i går. Øv i dag, så bliver den på ${current + 1}.`]
  return [title, `Øv i dag, så bliver det ${current + 1}.`]
}

/** What today's session will hold, in words. */
function outlook(p: Progress, today: Day): string {
  const due = dueItems(p, today).length
  const fresh = newWords(p, today).length
  const parts = [due && `${due} til gentagelse`, fresh && plural(fresh, 'nyt ord', 'nye ord')].filter(Boolean)
  return parts.join(' og ') || 'Lyt, tal og genopfrisk det sværeste'
}

export function Home({ onStart, update }: { onStart: () => void; update?: () => void }) {
  const { progress } = useStore()
  const today = useToday()
  const [title, line] = headline(progress.days, today)
  const { freezes } = streakOf(progress.days, today)
  const isDone = Boolean(progress.days[today])

  return (
    <main className="screen">
      <p className="wordmark">racha</p>
      {isIPhone() && !isStandalone() && (
        <p className="notice">
          Føj racha til din hjemmeskærm, før du begynder: tryk på Del og derefter Føj til hjemmeskærm. Det, du laver her i browseren, følger ikke med af sig selv.
        </p>
      )}
      {update && (
        <button type="button" className="notice" onClick={update}>
          En ny version er klar. Tryk for at opdatere.
        </button>
      )}
      <h1>{title}</h1>
      <p className="lead">{line}</p>
      <Wall days={progress.days} today={today} />
      <button type="button" className={isDone ? 'secondary tall' : 'primary tall'} onClick={onStart}>
        {isDone ? 'Tag en runde mere' : 'Start'}
      </button>
      <p className="lead center">{outlook(progress, today)}</p>
      <p className="freezes">
        <span className="mini"><Tile state="frozen" /></span>
        <span>
          {freezes ? plural(freezes, 'frysning klar', 'frysninger klar') : 'Ingen frysninger endnu'}
          <span className="sub">En frysning redder stimen, hvis du misser en dag. Du får en for hver 7 dage, du øver, og kan gemme 2.</span>
        </span>
      </p>
    </main>
  )
}
