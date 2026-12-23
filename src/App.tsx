import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Course, Settings as SettingsIcon, Words as WordsIcon } from './components/icons.tsx'
import { SpeechNotice } from './components/SpeechNotice.tsx'
import { dayOf } from './engine/progress.ts'
import { dailySession, type SessionPlan } from './engine/session.ts'
import { getState } from './lib/store.ts'
import { startSync } from './lib/sync.ts'
import { Home } from './screens/Home.tsx'
import { Session } from './screens/Session.tsx'
import { Settings } from './screens/Settings.tsx'
import { SpeechTest } from './screens/SpeechTest.tsx'
import { Words } from './screens/Words.tsx'

const TABS = [
  ['home', 'I dag', Course],
  ['words', 'Ord', WordsIcon],
  ['settings', 'Indstillinger', SettingsIcon],
] as const

export function App() {
  const [tab, setTab] = useState<(typeof TABS)[number][0] | 'speech-test'>('home')
  const [plan, setPlan] = useState<SessionPlan | null>(null)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(startSync, [])

  const open = (next: typeof tab) => {
    setTab(next)
    window.scrollTo(0, 0)
  }

  const start = () => {
    const { progress, settings } = getState()
    // Asks the browser not to clear progress when storage runs low.
    void navigator.storage?.persist?.()
    setPlan(dailySession(progress, dayOf(new Date()), settings))
  }

  if (plan)
    return (
      <>
        <Session
          plan={plan}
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
