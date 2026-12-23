import { useEffect, useRef, useState } from 'react'
import { isStandalone } from '../lib/platform.ts'
import { speak, stopSpeaking } from '../lib/speech.ts'
import { loadSpeechLog, saveSpeechLog } from '../lib/store.ts'

/** The parts of the Web Speech API used here. TypeScript does not ship types for it, and Safari still prefixes it. */
type Recognition = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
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

/** Known fault in iOS: recognition can hang without an error or an end, so the test always ends by itself. */
const TIME_LIMIT = 10_000
/** How long a stopped recognition has to hand over its last result before it is cut off. */
const LAST_RESULT_WITHIN = 1500
const ERRORS: Record<string, string> = {
  'not-allowed': 'Appen har ikke lov til at bruge mikrofonen.',
  'service-not-allowed': 'iPhonen tillader ikke talegenkendelse i denne app.',
  'no-speech': 'Der blev ikke hørt nogen tale.',
  'audio-capture': 'Mikrofonen kunne ikke åbnes.',
  network: 'Der er ingen forbindelse til talegenkendelsen.',
}

const PHRASE = 'Quiero un café con leche, por favor'

/** Tries Spanish speech recognition on the phone. The outcome decides how speaking is checked in version 2. */
export function SpeechTest({ onClose }: { onClose: () => void }) {
  const Engine = (window as WithRecognition).SpeechRecognition ?? (window as WithRecognition).webkitSpeechRecognition
  const [log, setLog] = useState(() => [
    // Kept from last time, in case the phone froze and the app had to be closed.
    ...loadSpeechLog(),
    `Åbnet fra: ${isStandalone() ? 'hjemmeskærmen' : 'browseren'}`,
    `Talegenkendelse: ${Engine ? 'findes' : 'findes ikke'}`,
    navigator.userAgent,
  ])
  const [isOn, setOn] = useState(false)
  const [status, setStatus] = useState(Engine ? '' : 'Talegenkendelse findes ikke her.')
  const [copied, setCopied] = useState<boolean>()
  useEffect(() => saveSpeechLog(log), [log])
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])

  const listen = () => {
    if (!Engine) return
    // While the page is set to play sound, the microphone cannot be opened.
    stopSpeaking()
    const began = performance.now()
    const add = (line: string) => setLog((l) => [...l, `${((performance.now() - began) / 1000).toFixed(1)} s  ${line}`])
    let isAnswered = false
    let hasEnded = false
    let limit: ReturnType<typeof setTimeout> | undefined
    const answer = (text: string) => {
      isAnswered = true
      setStatus(text)
    }
    const r = new Engine()

    // The page is released first, whatever the phone does with the microphone.
    const release = (line: string, unanswered: string) => {
      if (stop.current !== stopTest) return
      stop.current = undefined
      clearTimeout(limit)
      setOn(false)
      if (!isAnswered) setStatus(unanswered)
      add(line)
    }
    const letGo = () => {
      const attempt = (end: () => void) => {
        try {
          if (!hasEnded) end()
        } catch (e) {
          add(`kunne ikke stoppe: ${String(e)}`)
        }
      }
      setTimeout(() => attempt(() => r.stop()))
      setTimeout(() => attempt(() => r.abort()), LAST_RESULT_WITHIN)
    }
    const stopTest = () => {
      release('stoppet', 'Stoppet, før telefonen svarede.')
      letGo()
    }
    const startLimit = () => {
      clearTimeout(limit)
      limit = setTimeout(() => {
        release('tiden er gået, telefonen sluttede ikke selv', 'Telefonen svarede ikke. Kopiér resultatet, eller prøv igen.')
        letGo()
      }, TIME_LIMIT)
    }

    r.lang = 'es-ES'
    r.interimResults = true
    r.maxAlternatives = 3
    r.onstart = () => add('startet')
    r.onaudiostart = () => {
      add('mikrofonen er åben')
      // The question about the microphone may have taken a while to answer.
      if (stop.current === stopTest) startLimit()
    }
    r.onspeechstart = () => add('hører tale')
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1]
      const heard = Array.from(last, (a) => `“${a.transcript}” (${a.confidence.toFixed(2)})`).join(', ')
      answer(`Hørte: “${last[0].transcript}”`)
      add(`${last.isFinal ? 'resultat' : 'undervejs'}: ${heard}`)
    }
    r.onnomatch = () => add('intet genkendt')
    r.onerror = (e) => {
      add(`fejl: ${e.error} ${e.message ?? ''}`)
      // Being cut off by us is not the phone's answer.
      if (e.error !== 'aborted') answer(ERRORS[e.error] ?? `Fejl: ${e.error}`)
    }
    r.onend = () => {
      hasEnded = true
      if (stop.current === stopTest) release('slut', 'Mikrofonen stoppede uden et resultat.')
      else add('slut')
    }

    stop.current = stopTest
    setStatus('Sig sætningen nu.')
    setCopied(undefined)
    setOn(true)
    startLimit()
    try {
      r.start()
    } catch (e) {
      hasEnded = true
      release(`kunne ikke starte: ${String(e)}`, 'Mikrofonen kunne ikke startes.')
    }
  }

  return (
    <main className="screen">
      <h1>Test af talegenkendelse</h1>
      <p className="lead">Åbn appen fra hjemmeskærmen, tryk på Lyt til mig, og sig sætningen højt. Testen stopper selv efter højst 10 sekunder. Prøv et par gange, og kopiér så resultatet.</p>
      <p className="prompt" lang="es">{PHRASE}</p>
      <button type="button" className="primary" disabled={!Engine} onClick={() => (isOn ? stop.current?.() : listen())}>
        {isOn ? 'Stop' : 'Lyt til mig'}
      </button>
      <p role="status" className="lead">{status}</p>
      <button
        type="button"
        className="secondary"
        onClick={() => {
          stop.current?.()
          speak(PHRASE, { isTapped: true })
        }}
      >
        Hør sætningen
      </button>
      <button
        type="button"
        className="secondary"
        onClick={() => void navigator.clipboard.writeText(log.join('\n')).then(() => setCopied(true), () => setCopied(false))}
      >
        {copied ? 'Kopieret' : 'Kopiér resultatet'}
      </button>
      {copied === false && <p className="message">Det kunne ikke kopieres. Hold fingeren på teksten herunder i stedet.</p>}
      <button type="button" className="secondary" onClick={onClose}>
        Luk testen
      </button>
      <p className="log" role="log">{log.join('\n')}</p>
    </main>
  )
}
