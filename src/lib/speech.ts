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

// Safari can drop an utterance that nothing refers to before it has finished.
let current: SpeechSynthesisUtterance | undefined

export function speak(text: string, slow = getState().settings.slow) {
  if (!synth) return
  synth.cancel()
  current = new SpeechSynthesisUtterance(text)
  current.lang = 'es-ES'
  const voice = pickVoice()
  if (voice) current.voice = voice
  current.rate = slow ? 0.6 : 0.9
  synth.speak(current)
}

export const stopSpeaking = () => synth?.cancel()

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
