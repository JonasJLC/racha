import { useState, type FormEvent } from 'react'
import { logIn, logOut, sync, useSync, type LoginProblem, type SyncProblem } from '../lib/sync.ts'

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

const LOGIN_PROBLEMS: Record<LoginProblem, string> = {
  refused: 'E-mail eller adgangskode er forkert.',
  failed: 'Login lykkedes ikke. Tjek forbindelsen, og prøv igen.',
}

function Login() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // Read from the form itself: a password manager may fill in the fields without telling React.
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setMessage('')
    const problem = await logIn(String(form.get('email')).trim(), String(form.get('password')))
    if (problem) setMessage(LOGIN_PROBLEMS[problem])
    setBusy(false)
  }

  return (
    <form className="login" onSubmit={submit}>
      <p className="sub">Log ind for at gemme dine fremskridt uden for telefonen.</p>
      <input className="field" name="email" type="email" autoComplete="username" required placeholder="E-mail" aria-label="E-mail" />
      <input className="field" name="password" type="password" autoComplete="current-password" required placeholder="Adgangskode" aria-label="Adgangskode" />
      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Logger ind …' : 'Log ind'}
      </button>
      <p role="status" className="message">{message}</p>
    </form>
  )
}
