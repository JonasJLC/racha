import { useSyncExternalStore } from 'react'
import { getState } from './store.ts'

const synth: SpeechSynthesis | undefined = window.speechSynthesis

/** Spain first, then any Spanish; within those, the downloaded higher-quality voices. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const score = (v: SpeechSynthesisVoice) => {
    const lang = v.lang.replace('_', '-').toLowerCase()
    if (!lang.startsWith('es')) return 0
    return 1 + (lang === 'es-es' ? 10 : 0) + (/premium|enhanced|siri/i.test(v.name) ? 3 : 0) + (/m[oó]nica|marisol/i.test(v.name) ? 1 : 0)
  }
  return synth
    ?.getVoices()
    .filter((v) => score(v) > 0)
    .sort((a, b) => score(b) - score(a))[0]
}

export type SpeechProblem = 'unsupported' | 'no-start'
const SHOWN_FOR = 8000
let problem: SpeechProblem | undefined
const listeners = new Set<() => void>()
let fade: ReturnType<typeof setTimeout> | undefined
function report(next?: SpeechProblem) {
  clearTimeout(fade)
  if (next) fade = setTimeout(report, SHOWN_FOR)
  if (next === problem) return
  problem = next
  listeners.forEach((l) => l())
}
/** Why the last thing was not said, so that a speaker button never fails without a word. */
export const useSpeechProblem = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => problem,
  )

/** Safari's own API for how a page's sound behaves. TypeScript does not know it yet. */
const audioSession = (navigator as { audioSession?: { type: string } }).audioSession
export const canPlayThroughSilentMode = audioSession !== undefined
let hush: HTMLAudioElement | undefined

/** 0.05 seconds of silence as a WAV file. */
function silence(): string {
  const samples = 400
  const header = new DataView(new ArrayBuffer(44))
  const text = (at: number, s: string) => [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  header.setUint32(4, 36 + samples, true)
  text(8, 'WAVEfmt ')
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, 8000, true)
  header.setUint32(28, 8000, true)
  header.setUint16(32, 1, true)
  header.setUint16(34, 8, true)
  text(36, 'data')
  header.setUint32(40, samples, true)
  return URL.createObjectURL(new Blob([header, new Uint8Array(samples).fill(128)], { type: 'audio/wav' }))
}

/**
 * An iPhone on silent also silences speech from a web page. Asking for "playback" and playing a sound file, even an
 * empty one, puts the page in the same class as a video, which is heard anyway. Only Safari has this API and this problem.
 */
function playThroughSilentMode() {
  if (!audioSession || !getState().settings.throughSilent) return
  audioSession.type = 'playback'
  hush ??= new Audio(silence())
  hush.currentTime = 0
  // Refused outside a tap, which is fine: the speech itself may still be allowed.
  hush.play().catch(() => {})
}

/** Hands the sound back, so that other apps can play again and the microphone can be opened. */
function releaseAudio() {
  if (audioSession && audioSession.type !== 'auto') audioSession.type = 'auto'
}

// Safari can drop an utterance that nothing refers to before it has finished.
let current: SpeechSynthesisUtterance | undefined
let queued: ReturnType<typeof setTimeout> | undefined
let watchdog: ReturnType<typeof setTimeout> | undefined
/** Safari drops what is said in the same moment as a cancel. */
const AFTER_CANCEL = 150
const MUST_START_WITHIN = 3000

/** isTapped: the learner asked for it, so it is worth saying so when nothing comes out. */
export function speak(text: string, { slow = getState().settings.slow, isTapped = false } = {}) {
  if (!synth) {
    if (isTapped) report('unsupported')
    return
  }
  const isBusy = synth.speaking || synth.pending
  stopSpeaking()
  const utterance = new SpeechSynthesisUtterance(text)
  current = utterance
  utterance.lang = 'es-ES'
  const voice = pickVoice()
  if (voice) utterance.voice = voice
  utterance.rate = slow ? 0.6 : 0.9
  // Events from an utterance that has been replaced say nothing about the new one.
  const ifCurrent = (then: () => void) => () => {
    if (current === utterance) then()
  }
  utterance.onstart = ifCurrent(() => {
    clearTimeout(watchdog)
    report()
  })
  utterance.onend = ifCurrent(releaseAudio)
  const fail = ifCurrent(() => {
    clearTimeout(watchdog)
    releaseAudio()
    if (isTapped) report('no-start')
  })
  utterance.onerror = fail
  watchdog = setTimeout(fail, MUST_START_WITHIN)

  // At once when possible: iPhones only allow the first speech from inside a tap.
  playThroughSilentMode()
  if (isBusy) queued = setTimeout(() => synth.speak(utterance), AFTER_CANCEL)
  else synth.speak(utterance)
}

export function stopSpeaking() {
  clearTimeout(queued)
  clearTimeout(watchdog)
  current = undefined
  report()
  if (synth && (synth.speaking || synth.pending)) synth.cancel()
  releaseAudio()
}

/** The voice's name, or undefined while loading or when the device has no Spanish voice. */
export function useVoiceName(): string | undefined {
  return useSyncExternalStore(
    (l) => {
      synth?.addEventListener?.('voiceschanged', l)
      return () => synth?.removeEventListener?.('voiceschanged', l)
    },
    () => pickVoice()?.name,
  )
}
