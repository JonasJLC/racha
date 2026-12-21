import { useRef, useState } from 'react'
import { dayOf, emptyProgress, parseProgress, type Progress } from '../engine/progress.ts'
import { saveFile } from '../lib/platform.ts'
import { speak, useVoiceName } from '../lib/speech.ts'
import { setProgress, setSettings, useStore } from '../lib/store.ts'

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

const summary = (p: Progress) => `${Object.keys(p.done).length} lessons and ${Object.keys(p.days).length} days of practice`

export function Settings() {
  const { progress, settings } = useStore()
  const voice = useVoiceName()
  const file = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState<Progress | null>(null)
  const [message, setMessage] = useState('')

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
    if (!parsed) return setMessage(`${f.name} is not a racha backup. Nothing was changed.`)
    setMessage('')
    ask(parsed)
  }
  const ask = (p: Progress) => {
    setPending(p)
    dialog.current?.showModal()
  }
  const erasing = pending !== null && Object.keys(pending.days).length === 0

  return (
    <main className="screen settings">
      <h1>Settings</h1>

      <section>
        <h2>Sound</h2>
        <Switch label="Listening exercises" hint="Turn off when you can’t have sound on" on={settings.listening} onChange={(listening) => setSettings({ listening })} />
        <Switch label="Say the answer" hint="Hear the Spanish after each exercise" on={settings.sayAnswers} onChange={(sayAnswers) => setSettings({ sayAnswers })} />
        <Switch label="Speak slowly" hint="For everything the app says" on={settings.slow} onChange={(slow) => setSettings({ slow })} />
        <button type="button" className="row" onClick={() => speak('Hola, ¿cómo te llamas?')}>
          <span>
            Test the voice
            <span className="sub">{voice ? `Using ${voice}` : 'No Spanish voice found on this device'}</span>
          </span>
        </button>
      </section>

      <section>
        <h2>Your progress</h2>
        <p className="sub">It lives only on this device. Deleting the app deletes it, so save a backup now and then.</p>
        <button type="button" className="row" onClick={backUp}>
          <span>
            Save a backup
            <span className="sub">{settings.lastBackup ? `Last saved ${settings.lastBackup}` : 'Never saved'}</span>
          </span>
        </button>
        <button type="button" className="row" onClick={() => file.current?.click()}>
          <span>
            Restore a backup
            <span className="sub">Replaces what is here now</span>
          </span>
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => readBackup(e.target.files?.[0])} />
        <button type="button" className="row danger" onClick={() => ask(emptyProgress())}>
          <span>Erase all progress</span>
        </button>
        <p role="status" className="message">{message}</p>
      </section>

      <dialog ref={dialog} aria-labelledby="replace-title">
        <h2 id="replace-title">{erasing ? 'Erase all progress?' : 'Replace your progress?'}</h2>
        <p>
          This device has {summary(progress)}.{' '}
          {erasing || !pending ? 'It will be gone for good unless you have a backup.' : `The backup has ${summary(pending)}.`}
        </p>
        <button
          type="button"
          className="primary destructive"
          onClick={() => {
            if (pending) setProgress(pending)
            dialog.current?.close()
          }}
        >
          {erasing ? 'Erase' : 'Replace'}
        </button>
        <button type="button" className="quiet" onClick={() => dialog.current?.close()}>
          Cancel
        </button>
      </dialog>
    </main>
  )
}
