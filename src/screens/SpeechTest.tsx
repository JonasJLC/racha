import { useEffect, useRef, useState } from 'react'
import { isStandalone } from '../lib/platform.ts'
import { speak } from '../lib/speech.ts'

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
  const [copied, setCopied] = useState(false)
  const active = useRef<Recognition>(undefined)
  useEffect(() => () => active.current?.abort(), [])

  const listen = () => {
    if (!Engine) return
    const began = performance.now()
    const add = (line: string) => setLog((l) => [...l, `${((performance.now() - began) / 1000).toFixed(1)} s  ${line}`])
    const r = new Engine()
    active.current = r
    r.lang = 'es-ES'
    r.interimResults = true
    r.maxAlternatives = 3
    r.onstart = () => add('startet')
    r.onaudiostart = () => add('mikrofonen er åben')
    r.onspeechstart = () => add('hører tale')
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1]
      const heard = Array.from(last, (a) => `“${a.transcript}” (${a.confidence.toFixed(2)})`).join(', ')
      add(`${last.isFinal ? 'resultat' : 'undervejs'}: ${heard}`)
    }
    r.onnomatch = () => add('intet genkendt')
    r.onerror = (e) => add(`fejl: ${e.error} ${e.message ?? ''}`)
    r.onend = () => {
      add('slut')
      setOn(false)
    }
    setCopied(false)
    try {
      r.start()
      setOn(true)
    } catch (e) {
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
      {isOn && (
        <button type="button" className="secondary" onClick={() => active.current?.abort()}>
          Stop
        </button>
      )}
      <button type="button" className="secondary" disabled={isOn} onClick={() => speak(PHRASE)}>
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
