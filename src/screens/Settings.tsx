import { useRef, useState } from 'react'
import { Account } from '../components/Account.tsx'
import { asReplacement, dayOf, emptyProgress, parseProgress, type Progress } from '../engine/progress.ts'
import { saveFile } from '../lib/platform.ts'
import { plural } from '../lib/plural.ts'
import { canPlayThroughSilentMode, speak, useVoiceName } from '../lib/speech.ts'
import { setProgress, setSettings, useStore } from '../lib/store.ts'
import { isSyncAvailable, sync } from '../lib/sync.ts'

function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="row">
      <span>
        {label}
        <span className="sub">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

const summary = (p: Progress) => {
  const days = new Set([...Object.keys(p.days), ...Object.keys(p.exams.days)]).size
  const parts = [plural(days, 'dags øvelse', 'dages øvelse'), plural(Object.keys(p.items).length, 'ord eller sætning', 'ord og sætninger')]
  const answers = Object.keys(p.exams.answers).length
  if (answers) parts.push(plural(answers, 'eksamensspørgsmål', 'eksamensspørgsmål'))
  return `${parts.slice(0, -1).join(', ')} og ${parts.at(-1)}`
}

const isEmpty = (p: Progress) => [p.days, p.items, p.exams.days, p.exams.answers].every((part) => Object.keys(part).length === 0)

/** Taps on the version that open the speech test. It is a trial for version 2, not something to stumble upon. */
const TAPS = 5

export function Settings({ onSpeechTest }: { onSpeechTest: () => void }) {
  const { progress, settings } = useStore()
  const voice = useVoiceName()
  const file = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState<Progress | null>(null)
  const [message, setMessage] = useState('')
  const taps = useRef(0)

  const backUp = async () => {
    const today = dayOf(new Date())
    if (await saveFile(`racha-${today}.json`, JSON.stringify(progress))) {
      setSettings({ lastBackup: today })
      setMessage('')
    }
  }
  const readBackup = async (f?: File) => {
    if (!f) return
    let parsed: Progress | null = null
    try {
      parsed = parseProgress(JSON.parse(await f.text()))
    } catch {
      // Not JSON; handled below with every other unusable file.
    }
    if (file.current) file.current.value = ''
    if (!parsed) return setMessage(`${f.name} er ikke en sikkerhedskopi fra racha. Intet er ændret.`)
    setMessage('')
    ask(parsed)
  }
  const ask = (p: Progress) => {
    setPending(p)
    dialog.current?.showModal()
  }
  const erasing = pending !== null && isEmpty(pending)

  return (
    <main className="screen settings">
      <h1>Indstillinger</h1>

      {isSyncAvailable && (
        <section>
          <h2>Konto</h2>
          <Account />
        </section>
      )}

      <section>
        <h2>Lyd</h2>
        <Switch label="Lytteøvelser" hint="Slå fra, når du ikke kan have lyd på" on={settings.listening} onChange={(listening) => setSettings({ listening })} />
        <Switch label="Sig svaret" hint="Hør det spanske efter hver øvelse" on={settings.sayAnswers} onChange={(sayAnswers) => setSettings({ sayAnswers })} />
        <Switch label="Tal langsomt" hint="Gælder alt, hvad appen siger" on={settings.slow} onChange={(slow) => setSettings({ slow })} />
        {canPlayThroughSilentMode && (
          <Switch label="Lyd på lydløs" hint="Hør det spanske, selv om telefonen er på lydløs. Musik fra andre apps kan stoppe." on={settings.throughSilent} onChange={(throughSilent) => setSettings({ throughSilent })} />
        )}
        <button type="button" className="row" onClick={() => speak('Hola, ¿cómo te llamas?', { isTapped: true })}>
          <span>
            Prøv stemmen
            <span className="sub">{voice ? `Bruger ${voice}` : 'Ingen spansk stemme fundet på denne enhed'}</span>
          </span>
        </button>
      </section>

      <section>
        <h2>Dine fremskridt</h2>
        <p className="sub">{isSyncAvailable ? 'Uden login findes de kun på denne enhed, og de forsvinder, hvis du sletter appen.' : 'De findes kun på denne enhed og forsvinder, hvis du sletter appen, så gem en sikkerhedskopi nu og da.'}</p>
        <button type="button" className="row" onClick={backUp}>
          <span>
            Gem en sikkerhedskopi
            <span className="sub">{settings.lastBackup ? `Sidst gemt ${settings.lastBackup}` : 'Aldrig gemt'}</span>
          </span>
        </button>
        <button type="button" className="row" onClick={() => file.current?.click()}>
          <span>
            Gendan en sikkerhedskopi
            <span className="sub">Erstatter det, der er her nu</span>
          </span>
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => readBackup(e.target.files?.[0])} />
        <button type="button" className="row danger" onClick={() => ask(emptyProgress())}>
          <span>Slet alle fremskridt</span>
        </button>
        <p role="status" className="message">{message}</p>
      </section>

      <button
        type="button"
        className="quiet version"
        onClick={() => {
          if (++taps.current >= TAPS) onSpeechTest()
        }}
      >
        racha, version 1
      </button>

      <dialog ref={dialog} aria-labelledby="replace-title">
        <h2 id="replace-title">{erasing ? 'Slet alle fremskridt?' : 'Erstat dine fremskridt?'}</h2>
        <p>
          Her ligger {summary(progress)}.{' '}
          {erasing || !pending ? 'Det forsvinder for altid, også fra din konto, medmindre du har en sikkerhedskopi.' : `Sikkerhedskopien har ${summary(pending)}.`}
        </p>
        <button
          type="button"
          className="primary destructive"
          onClick={() => {
            if (pending) setProgress(asReplacement(pending, new Date()))
            void sync()
            dialog.current?.close()
          }}
        >
          {erasing ? 'Slet' : 'Erstat'}
        </button>
        <button type="button" className="quiet" onClick={() => dialog.current?.close()}>
          Annullér
        </button>
      </dialog>
    </main>
  )
}
