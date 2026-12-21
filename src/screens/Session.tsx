import { useEffect, useRef, useState } from 'react'
import { ExerciseView, Say } from '../components/Exercise.tsx'
import { Close } from '../components/icons.tsx'
import { sentencesById } from '../content/course.ts'
import type { Grade } from '../engine/grade.ts'
import { currentStreak, dayOf, finishSession, type Day } from '../engine/progress.ts'
import { gradeExercise, solutionOf, withoutAudio, type Exercise } from '../engine/session.ts'
import { useVisibleHeight } from '../lib/platform.ts'
import { speak, stopSpeaking } from '../lib/speech.ts'
import { getState, setProgress } from '../lib/store.ts'
import { Wall } from './Home.tsx'

const isGraded = (ex: Exercise) => ex.kind !== 'tip' && ex.kind !== 'learn' && ex.kind !== 'match'

export type SessionPlan = { exercises: Exercise[]; lessonId?: string }

export function Session({ plan, onExit }: { plan: SessionPlan; onExit: () => void }) {
  useVisibleHeight()
  const [queue, setQueue] = useState(plan.exercises)
  const [at, setAt] = useState(0)
  const [answer, setAnswer] = useState<string | null>(null)
  const [grade, setGrade] = useState<Grade | null>(null)
  const [results, setResults] = useState<Record<string, boolean>>({})
  const [finishedOn, setFinishedOn] = useState<Day>()
  const quit = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLElement>(null)
  useEffect(() => stopSpeaking, [])

  if (finishedOn) return <Finished today={finishedOn} results={results} onExit={onExit} />

  const ex = queue[at]
  const graded = isGraded(ex)
  const isAudio = 'from' in ex && ex.from === 'audio'

  const next = () => {
    if (at + 1 === queue.length) {
      const today = dayOf(new Date())
      setProgress(finishSession(getState().progress, results, today, plan.lessonId))
      setFinishedOn(today)
      return
    }
    setAt(at + 1)
    setAnswer(null)
    setGrade(null)
    main.current?.scrollTo(0, 0)
  }

  const check = () => {
    if (answer === null) return
    const g = gradeExercise(ex, answer)
    setGrade(g)
    // Only the first try counts for review, and one miss outweighs a hit on the same word.
    const isRetry = at >= plan.exercises.length
    if (!isRetry) setResults((r) => ({ ...r, ...Object.fromEntries(ex.items.map((k) => [k, (r[k] ?? true) && g.ok])) }))
    if (!g.ok) setQueue((q) => [...q, ex])
    if (getState().settings.sayAnswers && 'es' in ex) speak(ex.es)
  }

  const cannotListen = () => setQueue((q) => q.map((e, i) => (i < at ? e : withoutAudio(e))))

  const submit = () => (graded && !grade ? check() : next())
  const ready = grade !== null || answer !== null || ex.kind === 'tip' || ex.kind === 'learn'

  return (
    <form
      className="session"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) submit()
      }}
    >
      <header>
        <button type="button" className="icon-button" aria-label="Leave lesson" onClick={() => quit.current?.showModal()}>
          <Close />
        </button>
        <div className="progress" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={at}>
          <span style={{ width: `${(at / queue.length) * 100}%` }} />
        </div>
      </header>

      <main ref={main}>
        <ExerciseView key={`${at}-${isAudio}`} ex={ex} locked={grade !== null} onAnswer={setAnswer} />
      </main>

      <footer className={grade ? (grade.ok ? 'right' : 'wrong') : ''}>
        <div role="status">{grade && <Feedback ex={ex} grade={grade} />}</div>
        {isAudio && !grade && (
          <button type="button" className="quiet" onClick={cannotListen}>
            I can’t listen now
          </button>
        )}
        <button type="submit" className="primary" disabled={!ready}>
          {graded && !grade ? 'Check' : 'Continue'}
        </button>
      </footer>

      <dialog ref={quit} aria-labelledby="quit-title">
        <h2 id="quit-title">Leave this lesson?</h2>
        <p>What you did in it is not saved, and it won’t count towards today.</p>
        <button type="button" className="primary" onClick={() => quit.current?.close()}>
          Keep going
        </button>
        <button type="button" className="quiet danger" onClick={onExit}>
          Leave
        </button>
      </dialog>
    </form>
  )
}

function Feedback({ ex, grade }: { ex: Exercise; grade: Grade }) {
  const solution = solutionOf(ex)
  const title = !grade.ok ? 'Not quite' : grade.note === 'accent' ? 'Right, but mind the accents' : grade.note === 'typo' ? 'Right, with a small typo' : 'Right'
  const show = !grade.ok || grade.note
  const lang = (ex.kind === 'choose' && ex.from !== 'en') || (ex.kind === 'build' && ex.from === 'es') ? 'en' : 'es'
  return (
    <div className="feedback">
      <div>
        <p className="verdict">{title}</p>
        {show && <p lang={lang}>{solution}</p>}
        {ex.kind === 'build' && ex.from === 'audio' && <Meaning es={ex.es} />}
      </div>
      {'es' in ex && <Say text={ex.es} />}
    </div>
  )
}

function Meaning({ es }: { es: string }) {
  const s = sentencesById.get(es)
  return s ? <p>{s.en}</p> : null
}

function Finished({ today, results, onExit }: { today: Day; results: Record<string, boolean>; onExit: () => void }) {
  const { progress } = getState()
  const streak = currentStreak(progress.days, today)
  const all = Object.values(results)
  const right = all.filter(Boolean).length
  const first = progress.days[today] === 1
  return (
    <div className="session finished">
      <main>
        <h1>{streak === 1 ? 'Day 1 is laid' : `${streak} days in a row`}</h1>
        <p className="lead">{first ? 'Today’s tile is on the wall.' : 'Another round done today.'}</p>
        <Wall days={progress.days} today={today} fresh={first} />
        <p className="lead">
          {right === all.length ? `All ${all.length} right on the first try.` : `${right} of ${all.length} right on the first try. The rest come back tomorrow.`}
        </p>
      </main>
      <footer>
        <button type="button" className="primary" onClick={onExit}>
          Done
        </button>
      </footer>
    </div>
  )
}
