import { useState, type FormEvent } from 'react'
import { logIn, logOut, sendCode, sync, useSync, type SyncProblem } from '../lib/sync.ts'

const PROBLEMS: Record<SyncProblem, string> = {
  offline: 'Ingen forbindelse. Alt er gemt på telefonen og bliver synkroniseret senere.',
  'no-access': 'Denne konto har ikke adgang til Racha.',
  'old-app': 'Dine data er gemt af en nyere version af appen. Opdatér appen for at synkronisere.',
  failed: 'Synkroniseringen lykkedes ikke. Alt er gemt på telefonen, og appen prøver igen.',
}

export function Account() {
  const { email, busy, problem, lastSync } = useSync()
  if (email === undefined && !problem) return <p className="sub">Henter din konto …</p>
  // After a failed start it is unknown whether anyone is logged in, so say what is wrong instead of asking for a login.
  if (email === undefined) return <Status text={PROBLEMS[problem!]} busy={busy} />
  if (email === null) return <Login />
  const text = problem
    ? PROBLEMS[problem]
    : lastSync
      ? `Sidst synkroniseret kl. ${lastSync.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' })}`
      : 'Synkroniserer …'
  return (
    <>
      <p className="sub">Logget ind som {email}</p>
      <Status text={text} busy={busy} />
      <button type="button" className="row" onClick={() => void logOut()}>
        <span>
          Log ud
          <span className="sub">Dine fremskridt bliver på telefonen</span>
        </span>
      </button>
    </>
  )
}

function Status({ text, busy }: { text: string; busy: boolean }) {
  return (
    <button type="button" className="row" disabled={busy} onClick={() => void sync()}>
      <span>
        Synkronisér nu
        <span className="sub" role="status">{busy ? 'Synkroniserer …' : text}</span>
      </span>
    </button>
  )
}

function Login() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [isSent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    if (!isSent) {
      if (await sendCode(email.trim())) setSent(true)
      else setMessage('Koden kunne ikke sendes. Tjek adressen og forbindelsen, og vent et minut, før du prøver igen.')
    } else if (!(await logIn(email.trim(), code.trim()))) setMessage('Koden passer ikke, eller den er udløbet.')
    setBusy(false)
  }

  return (
    <form className="login" onSubmit={submit}>
      <p className="sub">Log ind for at gemme dine fremskridt uden for telefonen. Du får en kode på e-mail.</p>
      {isSent ? (
        <input key="code" className="field" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="\s*[0-9]{6,10}\s*" required autoFocus placeholder="Kode fra e-mailen" aria-label="Kode fra e-mailen" />
      ) : (
        <input key="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" required placeholder="Din e-mail" aria-label="Din e-mail" />
      )}
      <button type="submit" className="primary" disabled={busy}>
        {isSent ? 'Log ind' : 'Send kode'}
      </button>
      {isSent && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            setSent(false)
            setCode('')
            setMessage('')
          }}
        >
          Brug en anden adresse
        </button>
      )}
      <p role="status" className="message">{message}</p>
    </form>
  )
}
