import { useEffect, useRef, useState } from 'react'
import { Title } from '../components/Exercise.tsx'
import { Close, Flag } from '../components/icons.tsx'
import { ReportForm } from '../components/ReportForm.tsx'
import { exams } from '../content/exams/index.ts'
import type { Exam } from '../content/exams/types.ts'
import { finishRound, recordAnswer } from '../engine/exam-progress.ts'
import { isCorrect, milestonesOf, readinessOf, ROUND_SECONDS, scoreOf, skillOf, type RoundQuestion } from '../engine/exam.ts'
import { dayOf, streakOf, type Day } from '../engine/progress.ts'
import { MILESTONES, percent } from '../lib/exam-text.ts'
import { plural } from '../lib/plural.ts'
import { getState, setProgress } from '../lib/store.ts'
import { sync } from '../lib/sync.ts'
import { useActiveSeconds } from '../lib/timer.ts'
import { Wall } from './Home.tsx'

/** Where the learner stood when the round began, to show what it gave. */
type Before = { xp: number; level: number; score: number; reached: Set<string> }

function standing(exam: Exam): Before {
  const p = getState().progress.exams
  const today = dayOf(new Date())
  const { xp, level } = scoreOf(p)
  return {
    xp,
    level,
    score: readinessOf(exam, p.answers, today).score,
    reached: new Set(milestonesOf(p, exams, today).filter((m) => m.done >= m.of).map((m) => m.id)),
  }
}

/** Unlike the Spanish session, every answer is saved at once: five spare minutes may well turn into three. */
export function ExamRound({ exam, questions, onExit }: { exam: Exam; questions: RoundQuestion[]; onExit: () => void }) {
  const [before] = useState(() => standing(exam))
  const [at, setAt] = useState(0)
  const [bar, setBar] = useState(0)
  const [picked, setPicked] = useState<string[]>([])
  const [isRight, setIsRight] = useState<boolean | null>(null)
  const [score, setScore] = useState({ right: 0, answered: 0 })
  const [finishedOn, setFinishedOn] = useState<Day>()
  const quit = useRef<HTMLDialogElement>(null)
  const report = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLElement>(null)
  const seconds = useActiveSeconds(() => Boolean(quit.current?.open || report.current?.open))

  // The explanation takes up room at the bottom and may cover the right answer.
  useEffect(() => {
    if (isRight === false) main.current?.querySelector('.option.right')?.scrollIntoView({ block: 'nearest' })
  }, [isRight])

  if (finishedOn) return <Finished exam={exam} today={finishedOn} before={before} {...score} onExit={onExit} />

  const { question, options } = questions[at]
  const needed = question.answers.length
  const checked = isRight !== null

  const pick = (option: string) => {
    if (needed === 1) return setPicked([option])
    if (picked.includes(option)) return setPicked(picked.filter((p) => p !== option))
    // A third choice replaces the oldest, so there is nothing to undo first.
    setPicked([...picked, option].slice(-needed))
  }

  const check = () => {
    const right = isCorrect(question, picked)
    const { progress } = getState()
    setProgress({ ...progress, exams: recordAnswer(progress.exams, question.id, right, dayOf(new Date())) })
    setIsRight(right)
    setScore((s) => ({ right: s.right + (right ? 1 : 0), answered: s.answered + 1 }))
  }

  const next = () => {
    const isLast = at + 1 >= questions.length || seconds() >= ROUND_SECONDS
    if (isLast) {
      const today = dayOf(new Date())
      const { progress } = getState()
      setProgress({ ...progress, exams: finishRound(progress.exams, today) })
      void sync()
      setFinishedOn(today)
      return
    }
    setAt(at + 1)
    // Whichever is further along: the questions or the clock.
    setBar(Math.max((at + 1) / questions.length, seconds() / ROUND_SECONDS))
    setPicked([])
    setIsRight(null)
    main.current?.scrollTo(0, 0)
  }

  const leave = () => {
    if (score.answered) void sync()
    onExit()
  }

  const ready = checked || picked.length === needed

  return (
    <>
      <form
        className="session exam-round"
        onSubmit={(e) => {
          e.preventDefault()
          if (checked) next()
          else if (ready) check()
        }}
      >
        <header>
          <button type="button" className="icon-button" aria-label="Forlad runden" onClick={() => (score.answered ? quit.current?.showModal() : leave())}>
            <Close />
          </button>
          <div className="progress" role="progressbar" aria-label="Rundens fremdrift" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(bar * 100)}>
            <span style={{ width: `${bar * 100}%` }} />
          </div>
          <button type="button" className="icon-button end" aria-label="Rapportér fejl" onClick={() => report.current?.showModal()}>
            <Flag />
          </button>
        </header>

        <main ref={main}>
          <p className="sub" lang="en">{skillOf(exam, question).name}</p>
          <Title key={question.id} lang="en">{question.ask}</Title>
          <div className="options" role="group" aria-label={needed === 1 ? 'Svar' : `Svar, vælg ${needed}`} lang="en">
            {options.map((o) => {
              const isAnswer = question.answers.includes(o)
              const mark = !checked ? '' : isAnswer ? 'right' : picked.includes(o) ? 'wrong' : ''
              return (
                <button key={o} type="button" className={`option ${mark}`} disabled={checked} aria-pressed={picked.includes(o)} onClick={() => pick(o)}>
                  {o}
                  {mark && <span className="sr-only" lang="da">{mark === 'right' ? ' (rigtigt svar)' : ' (forkert)'}</span>}
                </button>
              )
            })}
          </div>
        </main>

        <footer className={isRight === null ? '' : isRight ? 'right' : 'wrong'}>
          <div role="status">
            {isRight !== null && (
              <div className="feedback">
                <div>
                  <p className="verdict">{isRight ? 'Rigtigt' : 'Ikke helt'}</p>
                  <p className="why" lang="en">{question.why}</p>
                </div>
              </div>
            )}
          </div>
          {checked && (
            <a className="quiet source" href={question.source} target="_blank" rel="noreferrer">
              Læs mere i dokumentationen
            </a>
          )}
          <button type="submit" className="primary" disabled={!ready}>
            {checked ? 'Fortsæt' : needed > 1 && !ready ? `Vælg ${needed}` : 'Tjek'}
          </button>
        </footer>
      </form>

      <dialog ref={quit} aria-labelledby="quit-title">
        <h2 id="quit-title">Vil du stoppe her?</h2>
        <p>Dine svar er gemt. Kun en færdig runde giver en flise på væggen.</p>
        <button type="button" className="primary" onClick={() => quit.current?.close()}>
          Bliv ved
        </button>
        <button type="button" className="quiet danger" onClick={leave}>
          Stop
        </button>
      </dialog>

      <dialog ref={report} aria-labelledby="report-title">
        <ReportForm
          key={question.id}
          item={`q:${question.id}`}
          exercise={{ exam: exam.id, question, options }}
          answer={picked.join(' | ') || null}
          onClose={() => report.current?.close()}
        />
      </dialog>
    </>
  )
}

function Finished({ exam, today, before, right, answered, onExit }: { exam: Exam; today: Day; before: Before; right: number; answered: number; onExit: () => void }) {
  const p = getState().progress.exams
  const { current } = streakOf(p.days, today)
  const { xp, level } = scoreOf(p)
  const { score } = readinessOf(exam, p.answers, today)
  const reached = milestonesOf(p, exams, today).filter((m) => m.done >= m.of && !before.reached.has(m.id))
  const isFirst = p.days[today] === 1
  return (
    <div className="session finished">
      <main>
        <h1>{right === answered ? 'Alt var rigtigt' : `${right} af ${answered} rigtige`}</h1>
        <p className="lead">{right === answered ? 'Spørgsmålene kommer igen, lige før du ville glemme dem.' : 'Det, du missede, kommer igen fra i morgen.'}</p>
        <dl className="stats">
          <div>
            <dt>Klar til {exam.name}</dt>
            <dd>
              {percent(score)}
              <span className="sub">{percent(before.score) === percent(score) ? 'uændret' : `før ${percent(before.score)}`}</span>
            </dd>
          </div>
          <div>
            <dt>Point</dt>
            <dd>
              +{xp - before.xp}
              <span className="sub">{level > before.level ? `Nu niveau ${level}` : `niveau ${level}`}</span>
            </dd>
          </div>
          <div>
            <dt>Stime</dt>
            <dd>
              {current}
              <span className="sub">{current === 1 ? 'dag' : 'dage i træk'}</span>
            </dd>
          </div>
        </dl>
        {reached.length > 0 && (
          <p className="notice">
            {plural(reached.length, 'ny milepæl', 'nye milepæle')}: {reached.map((m) => MILESTONES[m.id]).join(', ')}
          </p>
        )}
        <Wall days={p.days} today={today} fresh={isFirst} />
      </main>
      <footer>
        <button type="button" className="primary" onClick={onExit}>
          Færdig
        </button>
      </footer>
    </div>
  )
}
