import { useState } from 'react'
import { Say, TipBody } from '../components/Exercise.tsx'
import { Chevron } from '../components/icons.tsx'
import { course, words } from '../content/course.ts'
import { wordKey } from '../engine/progress.ts'
import { fold } from '../engine/text.ts'
import { plural } from '../lib/plural.ts'
import { useStore } from '../lib/store.ts'

/** From FSRS stability: how many days the word is likely to last. */
const strength = (days: number) => (days < 2 ? 'Usikker' : days < 8 ? 'På vej' : days < 30 ? 'God' : 'Stærk')

export function Words() {
  const { progress } = useStore()
  const [query, setQuery] = useState('')
  const learned = words.filter((w) => progress.items[wordKey(w.es)]).reverse()
  const q = fold(query.trim().toLowerCase())
  const shown = learned.filter((w) => fold(`${w.es} ${w.da}`.toLowerCase()).includes(q))
  const started = course.filter((u) => u.lessons[0].words.some((w) => progress.items[wordKey(w.es)]))

  return (
    <main className="screen">
      <h1>{plural(learned.length, 'ord', 'ord')}</h1>
      <p className="lead">
        {learned.length ? `Ud af ${words.length} i kurset.` : 'Her samles de ord, du møder, så du kan slå dem op og høre dem igen.'}
      </p>

      {started.length > 0 && (
        <section className="tips" aria-label="Tips">
          {started.map((u) => (
            <details key={u.id}>
              <summary>
                <span>
                  <h2>{u.tip.title}</h2>
                  <span className="sub">{u.title}</span>
                </span>
                <Chevron size={18} />
              </summary>
              <TipBody lines={u.tip.body} />
            </details>
          ))}
        </section>
      )}

      {learned.length > 0 && (
        <>
          <input className="field" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find et ord" aria-label="Find et ord på spansk eller dansk" />
          <ul className="words">
            {shown.map((w) => (
              <li key={w.es}>
                <Say text={w.es} />
                <span>
                  <span lang="es" className="es">{w.es}</span>
                  <span className="sub">{w.da}</span>
                </span>
                <span className="count">{strength(progress.items[wordKey(w.es)].s)}</span>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="lead">Ingen af dine ord passer til “{query}”.</p>}
        </>
      )}
    </main>
  )
}
