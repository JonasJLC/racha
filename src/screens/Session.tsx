import { useEffect, useRef, useState } from 'react'
import { ExerciseView, Say } from '../components/Exercise.tsx'
import { Close, Flag } from '../components/icons.tsx'
import { ReportForm } from '../components/ReportForm.tsx'
import { sentencesById } from '../content/course.ts'
import { dayOf, finishSession, levelOf, streakOf, type Day, type Rating } from '../engine/progress.ts'
import {
  gradeExercise,
  isGraded,
  nextStep,
  ratingOf,
  SESSION_SECONDS,
  solutionOf,
  withoutAudio,
  type Exercise,
  type SessionPlan,
  type Verdict,
} from '../engine/session.ts'
import { levelText, outlook } from '../lib/course-text.ts'
import { useVisibleHeight } from '../lib/platform.ts'
import { plural } from '../lib/plural.ts'
import { preloadSpeech, speak, stopSpeaking, unlockSound } from '../lib/speech.ts'
import { getState, setProgress } from '../lib/store.ts'
import { sync } from '../lib/sync.ts'
import { useActiveSeconds } from '../lib/timer.ts'
import { Wall } from './Home.tsx'

type Props = { plan: SessionPlan; /** Starts another round. */ onNext: () => void; onExit: () => void }

export function Session({ plan: initial, onNext, onExit }: Props) {
  useVisibleHeight()
  const [plan, setPlan] = useState(initial)
  const [shown, setShown] = useState<number[]>(() => [nextStep(initial, [], 0) ?? 0])
  const [progress, setBar] = useState(0)
  const [answer, setAnswer] = useState<string | null>(null)
  const [grade, setGrade] = useState<Verdict | null>(null)
  const [results, setResults] = useState<Record<string, Rating>>({})
  const [finishedOn, setFinishedOn] = useState<Day>()
  const [levelBefore] = useState(() => levelOf(getState().progress)?.number)
  const quit = useRef<HTMLDialogElement>(null)
  const report = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLElement>(null)
  const seconds = useActiveSeconds(() => Boolean(quit.current?.open || report.current?.open))
  useEffect(() => {
    preloadSpeech(initial.steps.flatMap(({ ex }) => spokenIn(ex)))
    // Any tap will do, so that the sound is also ready after the app has been in the background.
    document.addEventListener('click', unlockSound, true)
    return () => {
      document.removeEventListener('click', unlockSound, true)
      stopSpeaking()
    }
  }, [initial])

  if (finishedOn) return <Finished today={finishedOn} results={results} levelBefore={levelBefore} onNext={onNext} onExit={onExit} />

  const at = shown.at(-1)!
  const { ex } = plan.steps[at]
  const graded = isGraded(ex)
  const isAudio = 'from' in ex && ex.from === 'audio'

  const next = () => {
    stopSpeaking()
    const following = nextStep(plan, shown, seconds())
    if (following === null) {
      const today = dayOf(new Date())
      setProgress(finishSession(getState().progress, results, today))
      void sync()
      setFinishedOn(today)
      return
    }
    setShown([...shown, following])
    // Whichever is further along: the exercises or the clock.
    setBar(Math.max(following / plan.steps.length, seconds() / SESSION_SECONDS))
    setAnswer(null)
    setGrade(null)
    main.current?.scrollTo(0, 0)
  }

  const check = () => {
    if (answer === null) return
    const g = gradeExercise(ex, answer)
    setGrade(g)
    setResults((r) => ({ ...r, ...Object.fromEntries(ex.items.map((key) => [key, ratingOf(g)])) }))
    if (getState().settings.sayAnswers && 'es' in ex) void speak(ex.es)
  }

  const cannotListen = () =>
    setPlan((p) => ({ ...p, steps: p.steps.map((s, i) => (i < at ? s : { ...s, ex: withoutAudio(s.ex) })) }))

  const submit = () => (graded && !grade ? check() : next())
  const ready = !graded || grade !== null || answer !== null

  return (
    <>
      <form
        className="session"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready) submit()
        }}
      >
        <header>
          <button type="button" className="icon-button" aria-label="Forlad sessionen" onClick={() => quit.current?.showModal()}>
            <Close />
          </button>
          <div className="progress" role="progressbar" aria-label="Sessionens fremdrift" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <button type="button" className="icon-button end" aria-label="Rapportér fejl" onClick={() => report.current?.showModal()}>
            <Flag />
          </button>
        </header>

        <main ref={main}>
          <ExerciseView key={`${at}-${isAudio}`} ex={ex} locked={grade !== null} onAnswer={setAnswer} />
        </main>

        <footer className={grade ? (grade.ok ? 'right' : 'wrong') : ''}>
          <div role="status">{grade && <Feedback ex={ex} grade={grade} />}</div>
          {isAudio && !grade && (
            <button type="button" className="quiet" onClick={cannotListen}>
              Jeg kan ikke lytte nu
            </button>
          )}
          <button type="submit" className="primary" disabled={!ready}>
            {ex.kind === 'speak' ? 'Jeg har sagt det' : graded && !grade ? 'Tjek' : 'Fortsæt'}
          </button>
        </footer>
      </form>

      <dialog ref={quit} aria-labelledby="quit-title">
        <h2 id="quit-title">Vil du forlade sessionen?</h2>
        <p>Det, du har lavet, bliver ikke gemt, og dagen tæller ikke med.</p>
        <button type="button" className="primary" onClick={() => quit.current?.close()}>
          Bliv ved
        </button>
        <button type="button" className="quiet danger" onClick={onExit}>
          Forlad
        </button>
      </dialog>

      <dialog ref={report} aria-labelledby="report-title">
        <ReportForm key={at} item={reportKey(ex)} exercise={ex} answer={answer} onClose={() => report.current?.close()} />
      </dialog>
    </>
  )
}

const spokenIn = (ex: Exercise) => ('es' in ex ? [ex.es] : ex.kind === 'learn' ? [ex.word.es, ...(ex.example ? [ex.example.es] : [])] : [])

/** What a report is filed under: the reviewed item, or what a new word or a spoken sentence would be reviewed as. */
const reportKey = (ex: Exercise) => ex.items[0] ?? (ex.kind === 'learn' ? `w:${ex.word.es}` : ex.kind === 'speak' ? `s:${ex.es}` : ex.kind)

function Feedback({ ex, grade }: { ex: Exercise; grade: Verdict }) {
  const title = !grade.ok ? 'Ikke helt' : grade.note === 'accent' ? 'Rigtigt, men husk accenterne' : grade.note === 'typo' ? 'Rigtigt, med en lille slåfejl' : 'Rigtigt'
  return (
    <div className="feedback">
      <div>
        <p className="verdict">{title}</p>
        {(!grade.ok || grade.note) && <p lang={ex.kind === 'choose' ? 'da' : 'es'}>{solutionOf(ex)}</p>}
        {grade.why && <p className="why">{grade.why}</p>}
        {ex.kind === 'build' && ex.from === 'audio' && <p>{sentencesById.get(ex.es)?.da}</p>}
      </div>
      {'es' in ex && <Say text={ex.es} />}
    </div>
  )
}

type FinishedProps = { today: Day; results: Record<string, Rating>; levelBefore?: number; onNext: () => void; onExit: () => void }

function Finished({ today, results, levelBefore, onNext, onExit }: FinishedProps) {
  const { progress } = getState()
  const { current } = streakOf(progress.days, today)
  const all = Object.values(results)
  const right = all.filter((r) => r !== 'again').length
  const rounds = progress.days[today]
  const first = rounds === 1
  const isNewLevel = levelOf(progress)?.number !== levelBefore
  return (
    <div className="session finished">
      <main>
        <h1>{!first ? `Runde ${rounds} er klaret` : current === 1 ? 'Første dag er lagt' : `${current} dage i træk`}</h1>
        <p className="lead">{first ? 'Dagens flise er på væggen.' : 'Du rykker videre for hver runde, du tager.'}</p>
        <Wall days={progress.days} today={today} fresh={first} />
        {all.length > 0 && (
          <p className="lead">
            {right === all.length
              ? `${plural(all.length, 'svar', 'svar')}, og alt var rigtigt.`
              : `${right} af ${all.length} var rigtige. Resten kommer igen i morgen.`}
          </p>
        )}
        <p className="lead">
          {isNewLevel && <strong>Nyt niveau! </strong>}
          {levelText(progress)}. Næste runde: {outlook(progress, today).toLowerCase()}.
        </p>
      </main>
      <footer>
        <button type="button" className="primary" onClick={onNext}>
          Næste runde
        </button>
        <button type="button" className="quiet" onClick={onExit}>
          Færdig for i dag
        </button>
      </footer>
    </div>
  )
}
