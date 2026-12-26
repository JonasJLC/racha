import { useSyncExternalStore } from 'react'
import { clipName } from '../engine/clip.ts'
import { getState } from './store.ts'

/*
 * Everything the app says is a recorded clip, played by one <audio> element. An iPhone plays that like a video: also on
 * silent, and also outside a tap once the element has been played inside one. The phone's own reader is unreliable on
 * both counts, so it is only the way out when a clip cannot be played.
 */

export type SpeechProblem = 'no-start'
const SHOWN_FOR = 8000
let state: { problem?: SpeechProblem; /** What is being said now. */ saying?: string } = {}
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
function set(change: typeof state) {
  state = { ...state, ...change }
  listeners.forEach((l) => l())
}

let fade: ReturnType<typeof setTimeout> | undefined
function report(problem?: SpeechProblem) {
  clearTimeout(fade)
  if (problem) fade = setTimeout(report, SHOWN_FOR)
  if (problem !== state.problem) set({ problem })
}
/** Why the last thing was not said, so that a speaker button never fails without a word. */
export const useSpeechProblem = () => useSyncExternalStore(subscribe, () => state.problem)
export const useIsSaying = (text: string) => useSyncExternalStore(subscribe, () => state.saying === text)

/** Safari's own API for how a page's sound behaves. TypeScript does not know it yet. */
const audioSession = (navigator as { audioSession?: { type: string } }).audioSession
/** "playback" is heard on silent. "auto" lets other apps play again and the microphone open. */
function setAudioSession(type: 'playback' | 'auto') {
  if (audioSession && audioSession.type !== type) audioSession.type = type
}

/** 0.05 seconds of silence as a WAV file. */
function makeSilence(): string {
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
let silence: string | undefined

let player: HTMLAudioElement | undefined
let isUnlocked = false
/** Counts what has been asked for, so that a late answer to an earlier request is ignored. */
let turn = 0

/** Call inside a tap: it lets the sounds that follow play by themselves. Does nothing when they already may. */
export function unlockSound() {
  if (player && isUnlocked) return
  setAudioSession('playback')
  const el = (player ??= new Audio())
  el.src = silence ??= makeSilence()
  el.play().then(
    () => {
      if (el === player) isUnlocked = true
    },
    // Not in a tap, or already replaced by a clip.
    () => {},
  )
}

/** An element that has let us down, or slept in the background, may stay silent for good. The next tap makes a new one. */
function dropPlayer() {
  if (player) player.onpause = player.onended = null
  player?.pause()
  player = undefined
  isUnlocked = false
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') stopSpeaking()
  else dropPlayer()
})

const FETCH_WITHIN = 4000
const clips = new Map<string, string>()
/**
 * The clip as an address in memory. Safari asks for sound files in ranges, which the service worker's cache does not
 * answer, so the file cannot be played from its own address offline.
 */
async function loadClip(text: string): Promise<string> {
  const known = clips.get(text)
  if (known) return known
  const response = await fetch(`voice/${clipName(text)}`, { signal: AbortSignal.timeout(FETCH_WITHIN) })
  // A dev server answers a missing file with the page itself.
  if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) throw new Error(`No clip for “${text}”`)
  const url = clips.get(text) ?? URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'audio/mpeg' }))
  clips.set(text, url)
  return url
}
/** Fetches ahead, so that the sound comes the moment it is needed. */
export const preloadSpeech = (texts: string[]) => void Promise.allSettled(texts.map(loadClip))

const MUST_START_WITHIN = 2000
/** Resolves when the sound is really moving: a phone can accept play() and still stay silent. */
function play(url: string, rate: number, onEnd: () => void): Promise<void> {
  const el = (player ??= new Audio())
  return new Promise((resolve, reject) => {
    const limit = setTimeout(() => reject(new Error('The sound did not start')), MUST_START_WITHIN)
    el.ontimeupdate = () => {
      if (el.currentTime === 0) return
      clearTimeout(limit)
      if (el === player) isUnlocked = true
      resolve()
    }
    // These arrive late, and may be about what the element played before.
    el.onended = () => {
      if (el.ended) onEnd()
    }
    // A phone call or another app can cut the sound off.
    el.onpause = () => {
      if (el.paused) onEnd()
    }
    el.src = url
    // A new source goes back to the default rate, so that is the one to set.
    el.defaultPlaybackRate = el.playbackRate = rate
    el.play().catch((e: unknown) => {
      clearTimeout(limit)
      reject(e)
    })
  })
}

const synth: SpeechSynthesis | undefined = window.speechSynthesis
// Safari can drop an utterance that nothing refers to before it has finished.
let utterance: SpeechSynthesisUtterance | undefined
/** Spain first, then any Spanish. */
const pickVoice = () => {
  const spanish = synth?.getVoices().filter((v) => /^es/i.test(v.lang)) ?? []
  return spanish.find((v) => /^es[-_]es$/i.test(v.lang)) ?? spanish[0]
}
/** The phone's own reader. */
function readAloud(text: string, rate: number, onEnd: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!synth) return reject(new Error('No reader'))
    const u = (utterance = new SpeechSynthesisUtterance(text))
    const limit = setTimeout(() => reject(new Error('The reader did not start')), MUST_START_WITHIN)
    u.lang = 'es-ES'
    u.voice = pickVoice() ?? null
    u.rate = 0.9 * rate
    let hasStarted = false
    u.onstart = () => {
      hasStarted = true
      clearTimeout(limit)
      resolve()
    }
    u.onend = onEnd
    u.onerror = () => {
      clearTimeout(limit)
      if (hasStarted) onEnd()
      else reject(new Error('The reader failed'))
    }
    synth.speak(u)
  })
}

const SLOWER = 0.75

/** slower: than what is set in Settings. isTapped: the learner asked for it, so it is worth saying so when nothing comes out. */
export async function speak(text: string, { slower = false, isTapped = false } = {}) {
  const mine = ++turn
  const isCurrent = () => turn === mine
  const rate = (getState().settings.slow ? SLOWER : 1) * (slower ? SLOWER : 1)
  const end = () => {
    if (isCurrent()) stopSpeaking()
  }
  if (utterance) synth?.cancel()
  utterance = undefined
  player?.pause()
  report()
  set({ saying: text })
  setAudioSession('playback')
  // Before anything is waited for, while this is still inside the tap.
  if (isTapped) unlockSound()

  try {
    const url = clips.get(text) ?? (await loadClip(text))
    if (!isCurrent()) return
    await play(url, rate, end)
  } catch (e) {
    if (!isCurrent()) return
    const isForbidden = e instanceof DOMException && e.name === 'NotAllowedError'
    dropPlayer()
    try {
      if (isForbidden && !isTapped) throw e
      await readAloud(text, rate, end)
    } catch {
      if (!isCurrent()) return
      stopSpeaking()
      if (isTapped) report('no-start')
    }
  }
}

export function stopSpeaking() {
  turn++
  if (utterance) synth?.cancel()
  utterance = undefined
  player?.pause()
  report()
  if (state.saying !== undefined) set({ saying: undefined })
  setAudioSession('auto')
}
