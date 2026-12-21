import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Course, Settings as SettingsIcon, Words as WordsIcon } from './components/icons.tsx'
import { lessons } from './content/course.ts'
import { dayOf, dueItems, weakestItems } from './engine/progress.ts'
import { lessonSession, reviewSession } from './engine/session.ts'
import { getState } from './lib/store.ts'
import { Home } from './screens/Home.tsx'
import { Session, type SessionPlan } from './screens/Session.tsx'
import { Settings } from './screens/Settings.tsx'
import { Words } from './screens/Words.tsx'

const REVIEW_SIZE = 15
const TABS = [
  ['home', 'Learn', Course],
  ['words', 'Words', WordsIcon],
  ['settings', 'Settings', SettingsIcon],
] as const

export function App() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('home')
  const [plan, setPlan] = useState<SessionPlan | null>(null)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  const start = (next: SessionPlan) => {
    if (!next.exercises.length) return
    // Asks the browser not to clear progress when storage runs low.
    void navigator.storage?.persist?.()
    setPlan(next)
  }
  const startLesson = (id: string) => {
    const lesson = lessons.find((l) => l.id === id)!
    start({ lessonId: id, exercises: lessonSession(lesson, getState().settings) })
  }
  const startReview = () => {
    const { progress, settings } = getState()
    const due = dueItems(progress, dayOf(new Date()))
    const items = (due.length ? due : weakestItems(progress)).slice(0, REVIEW_SIZE)
    start({ exercises: reviewSession(items, settings) })
  }

  if (plan)
    return (
      <Session
        plan={plan}
        onExit={() => {
          setPlan(null)
          window.scrollTo(0, 0)
        }}
      />
    )

  return (
    <>
      {tab === 'home' && <Home onLesson={startLesson} onReview={startReview} update={needRefresh ? () => void updateServiceWorker() : undefined} />}
      {tab === 'words' && <Words onReview={startReview} />}
      {tab === 'settings' && <Settings />}
      <nav aria-label="Main">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => {
              setTab(id)
              window.scrollTo(0, 0)
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </>
  )
}
