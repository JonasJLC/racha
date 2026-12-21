import { useState } from 'react'
import { Say } from '../components/Exercise.tsx'
import { lessons } from '../content/course.ts'
import { dueItems } from '../engine/progress.ts'
import { wordKey } from '../engine/session.ts'
import { fold } from '../engine/text.ts'
import { useStore } from '../lib/store.ts'
import { useToday } from '../lib/today.ts'

const strength = (box: number) => (box === 0 ? 'Shaky' : box <= 2 ? 'Learning' : box <= 4 ? 'Good' : 'Strong')

export function Words({ onReview }: { onReview: () => void }) {
  const { progress } = useStore()
  const [query, setQuery] = useState('')
  const learned = lessons.flatMap((l) => l.words).filter((w) => progress.items[wordKey(w)]).reverse()
  const q = fold(query.trim().toLowerCase())
  const shown = learned.filter((w) => fold(`${w.es} ${w.en}`.toLowerCase()).includes(q))
  const due = dueItems(progress, useToday()).length

  return (
    <main className="screen">
      <h1>{learned.length === 1 ? '1 word' : `${learned.length} words`}</h1>
      {learned.length === 0 ? (
        <p className="lead">Words you meet in lessons are kept here, so you can look them up and hear them again.</p>
      ) : (
        <>
          <p className="lead">{due ? `${due} ${due === 1 ? 'is' : 'are'} ready for review, sentences included.` : 'Nothing is due for review today.'}</p>
          <button type="button" className={due ? 'primary tall' : 'secondary tall'} onClick={onReview}>
            {due ? 'Review now' : 'Practise the shakiest'}
          </button>
          <input className="field" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a word" aria-label="Find a word in Spanish or English" />
          <ul className="words">
            {shown.map((w) => (
              <li key={w.es}>
                <Say text={w.es} />
                <span>
                  <span lang="es" className="es">{w.es}</span>
                  <span className="sub">{w.en}</span>
                </span>
                <span className="count">{strength(progress.items[wordKey(w)].box)}</span>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="lead">No word you have learned matches “{query}”.</p>}
        </>
      )}
    </main>
  )
}
