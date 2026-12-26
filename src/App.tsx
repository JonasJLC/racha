import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Course, Exam as ExamIcon, Settings as SettingsIcon, Words as WordsIcon } from './components/icons.tsx'
import { SpeechNotice } from './components/SpeechNotice.tsx'
import { dayOf } from './engine/progress.ts'
import { dailySession, type SessionPlan } from './engine/session.ts'
import { planRound, type Focus, type RoundQuestion } from './engine/exam.ts'
import type { Exam } from './content/exams/types.ts'
import { unlockSound } from './lib/speech.ts'
import { getState, setSettings } from './lib/store.ts'
import { startSync } from './lib/sync.ts'
import { ExamRound } from './screens/ExamRound.tsx'
import { Exams } from './screens/Exams.tsx'
import { Home } from './screens/Home.tsx'
import { Session } from './screens/Session.tsx'
import { Settings } from './screens/Settings.tsx'
import { SpeechTest } from './screens/SpeechTest.tsx'
import { Words } from './screens/Words.tsx'

const TABS = [
  ['home', 'Spansk', Course],
  ['exams', 'Eksamen', ExamIcon],
  ['words', 'Ord', WordsIcon],
  ['settings', 'Indstillinger', SettingsIcon],
] as const

export function App() {
  const [tab, setTab] = useState<(typeof TABS)[number][0] | 'speech-test'>(() => getState().settings.start ?? 'home')
  const [plan, setPlan] = useState<{ round: number; plan: SessionPlan } | null>(null)
  const [round, setRound] = useState<{ exam: Exam; questions: RoundQuestion[] } | null>(null)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(startSync, [])

  const open = (next: typeof tab) => {
    setTab(next)
    if (next === 'home' || next === 'exams') setSettings({ start: next })
    window.scrollTo(0, 0)
  }

  const start = () => {
    unlockSound()
    const { progress, settings } = getState()
    // Asks the browser not to clear progress when storage runs low.
    void navigator.storage?.persist?.()
    const plan = dailySession(progress, dayOf(new Date()), settings)
    setPlan((last) => ({ round: (last?.round ?? 0) + 1, plan }))
  }

  const startRound = (exam: Exam, focus?: Focus) => {
    void navigator.storage?.persist?.()
    setRound({ exam, questions: planRound(exam, getState().progress.exams.answers, dayOf(new Date()), Math.random, focus) })
  }

  if (round)
    return (
      <ExamRound
        {...round}
        onExit={() => {
          setRound(null)
          window.scrollTo(0, 0)
        }}
      />
    )

  if (plan)
    return (
      <>
        <Session
          key={plan.round}
          plan={plan.plan}
          onNext={start}
          onExit={() => {
            setPlan(null)
            window.scrollTo(0, 0)
          }}
        />
        <SpeechNotice />
      </>
    )

  return (
    <>
      <SpeechNotice />
      {tab === 'home' && <Home onStart={start} update={needRefresh ? () => void updateServiceWorker() : undefined} />}
      {tab === 'exams' && <Exams onStart={startRound} update={needRefresh ? () => void updateServiceWorker() : undefined} />}
      {tab === 'words' && <Words />}
      {tab === 'settings' && <Settings onSpeechTest={() => open('speech-test')} />}
      {tab === 'speech-test' && <SpeechTest onClose={() => open('settings')} />}
      <nav aria-label="Hovedmenu">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => open(id)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </>
  )
}
