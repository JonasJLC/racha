import { useEffect, useRef, useState } from 'react'
import { isStandalone } from '../lib/platform.ts'
import { speak, stopSpeaking } from '../lib/speech.ts'

/** The parts of the Web Speech API used here. TypeScript does not ship types for it, and Safari still prefixes it. */
type Recognition = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  start(): void
  abort(): void
  onstart: (() => void) | null
  onaudiostart: (() => void) | null
  onspeechstart: (() => void) | null
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null
  onnomatch: (() => void) | null
  onerror: ((e: { error: string; message?: string }) => void) | null
  onend: (() => void) | null
}
type WithRecognition = { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }

/** Known fault in iOS: recognition can go deaf without an error, so silence must be reported here. */
const SILENT_AFTER = 8000
const ERRORS: Record<string, string> = {
  'not-allowed': 'Appen har ikke lov til at bruge mikrofonen.',
  'service-not-allowed': 'iPhonen tillader ikke talegenkendelse i denne app.',
  'no-speech': 'Der blev ikke hørt nogen tale.',
  'audio-capture': 'Mikrofonen kunne ikke åbnes.',
  network: 'Der er ingen forbindelse til talegenkendelsen.',
}

const PHRASE = 'Quiero un café con leche, por favor'

/** Tries Spanish speech recognition on the phone. The outcome decides how speaking is checked in version 2. */
export function SpeechTest() {
  const Engine = (window as WithRecognition).SpeechRecognition ?? (window as WithRecognition).webkitSpeechRecognition
  const [log, setLog] = useState([
    `Åbnet fra: ${isStandalone() ? 'hjemmeskærmen' : 'browseren'}`,
    `Talegenkendelse: ${Engine ? 'findes' : 'findes ikke'}`,
    navigator.userAgent,
  ])
  const [isOn, setOn] = useState(false)
  const [status, setStatus] = useState(Engine ? '' : 'Talegenkendelse findes ikke her.')
  const [copied, setCopied] = useState(false)
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])

  const listen = () => {
    if (!Engine) return
    // While the page is set to play sound, the microphone cannot be opened.
    stopSpeaking()
    let isAnswered = false
    const answer = (text: string) => {
      isAnswered = true
      setStatus(text)
    }
    setStatus('')
    const began = performance.now()
    const add = (line: string) => setLog((l) => [...l, `${((performance.now() - began) / 1000).toFixed(1)} s  ${line}`])
    const r = new Engine()
    r.lang = 'es-ES'
    r.interimResults = true
    r.maxAlternatives = 3
    r.onstart = () => add('startet')
    r.onaudiostart = () => add('mikrofonen er åben')
    r.onspeechstart = () => add('hører tale')
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1]
      const heard = Array.from(last, (a) => `“${a.transcript}” (${a.confidence.toFixed(2)})`).join(', ')
      answer(`Hørte: “${last[0].transcript}”`)
      add(`${last.isFinal ? 'resultat' : 'undervejs'}: ${heard}`)
    }
    r.onnomatch = () => add('intet genkendt')
    r.onerror = (e) => {
      answer(ERRORS[e.error] ?? `Fejl: ${e.error}`)
      add(`fejl: ${e.error} ${e.message ?? ''}`)
    }
    const deaf = setTimeout(() => {
      if (isAnswered) return
      add('intet svar fra telefonen')
      setStatus('Telefonen svarer ikke. Tryk på Stop, og prøv igen.')
    }, SILENT_AFTER)
    // Not left to `onend`: a deaf recognition may never confirm that it has ended.
    stop.current = () => {
      clearTimeout(deaf)
      r.onend = null
      r.abort()
      setOn(false)
    }
    r.onend = () => {
      clearTimeout(deaf)
      if (!isAnswered) setStatus('Mikrofonen stoppede uden et resultat.')
      add('slut')
      setOn(false)
    }
    setCopied(false)
    try {
      r.start()
      setOn(true)
    } catch (e) {
      clearTimeout(deaf)
      answer('Mikrofonen kunne ikke startes.')
      add(`kunne ikke starte: ${String(e)}`)
    }
  }

  return (
    <main className="screen">
      <h1>Test af talegenkendelse</h1>
      <p className="lead">Åbn appen fra hjemmeskærmen, tryk på Lyt til mig, og sig sætningen højt. Prøv et par gange, og kopiér så resultatet.</p>
      <p className="prompt" lang="es">{PHRASE}</p>
      <button type="button" className="primary" disabled={!Engine || isOn} onClick={listen}>
        {isOn ? 'Lytter …' : 'Lyt til mig'}
      </button>
      <p role="status" className="lead">{status}</p>
      {isOn && (
        <button type="button" className="secondary" onClick={() => stop.current?.()}>
          Stop
        </button>
      )}
      <button type="button" className="secondary" disabled={isOn} onClick={() => speak(PHRASE, { isTapped: true })}>
        Hør sætningen
      </button>
      <button
        type="button"
        className="secondary"
        onClick={() => void navigator.clipboard.writeText(log.join('\n')).then(() => setCopied(true), () => setCopied(false))}
      >
        {copied ? 'Kopieret' : 'Kopiér resultatet'}
      </button>
      <p className="log" role="log">{log.join('\n')}</p>
    </main>
  )
}
