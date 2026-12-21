import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Exercise } from '../engine/session.ts'
import { speak } from '../lib/speech.ts'
import { Speaker } from './icons.tsx'

type Of<K extends Exercise['kind']> = Extract<Exercise, { kind: K }>

/** Every exercise reports its current answer, or null while there is nothing to check yet. */
type Props<K extends Exercise['kind']> = { ex: Of<K>; locked: boolean; onAnswer: (answer: string | null) => void }

export function Say({ text, big }: { text: string; big?: boolean }) {
  return (
    <button type="button" className={big ? 'say big' : 'say'} onClick={() => speak(text)} aria-label={big ? 'Play again' : `Listen: ${text}`}>
      <Speaker size={big ? 34 : 22} />
    </button>
  )
}

function Prompt({ from, text, slowable }: { from: 'es' | 'en' | 'audio'; text: string; slowable?: boolean }) {
  useEffect(() => {
    if (from === 'audio') speak(text)
  }, [from, text])
  if (from === 'audio')
    return (
      <div className="prompt audio">
        <Say text={text} big />
        {slowable && (
          <button type="button" className="quiet" onClick={() => speak(text, true)}>
            Slower
          </button>
        )}
      </div>
    )
  return (
    <div className="prompt">
      {from === 'es' && <Say text={text} />}
      <p lang={from}>{text}</p>
    </div>
  )
}

function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // Moves VoiceOver to each new exercise.
  useEffect(() => ref.current?.focus(), [])
  return (
    <h1 ref={ref} tabIndex={-1}>
      {children}
    </h1>
  )
}

function Options({ options, answer, locked, lang, onAnswer }: { options: string[]; answer: string; locked: boolean; lang: string; onAnswer: (a: string) => void }) {
  const [picked, setPicked] = useState<string>()
  return (
    <div className="options" role="group" aria-label="Answers">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          lang={lang}
          disabled={locked}
          aria-pressed={picked === o}
          className={`option ${locked && o === answer ? 'right' : locked && o === picked ? 'wrong' : ''}`}
          onClick={() => {
            setPicked(o)
            onAnswer(o)
          }}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

export function Tip({ ex }: { ex: Of<'tip'> }) {
  return (
    <>
      <Title>{ex.unit.tip.title}</Title>
      <TipBody lines={ex.unit.tip.body} />
    </>
  )
}

export function TipBody({ lines }: { lines: string[] }) {
  return (
    <div className="tip-body">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  )
}

function Learn({ ex }: Props<'learn'>) {
  const { es, en, note } = ex.word
  useEffect(() => speak(es), [es])
  return (
    <>
      <Title>New word</Title>
      <div className="learn">
        <Say text={es} big />
        <p className="learn-es" lang="es">{es}</p>
        <p className="learn-en">{en}</p>
        {note && <p className="note">{note}</p>}
      </div>
    </>
  )
}

function Choose({ ex, locked, onAnswer }: Props<'choose'>) {
  const title = { es: 'What does this mean?', en: 'How do you say this?', audio: 'What do you hear?' }[ex.from]
  return (
    <>
      <Title>{title}</Title>
      <Prompt from={ex.from} text={ex.prompt} />
      <Options {...ex} lang={ex.from === 'en' ? 'es' : 'en'} locked={locked} onAnswer={onAnswer} />
    </>
  )
}

function Gap({ ex, locked, onAnswer }: Props<'gap'>) {
  const [picked, setPicked] = useState('')
  return (
    <>
      <Title>Fill the gap</Title>
      <div className="prompt stacked">
        <p lang="es">
          {ex.before}
          <span className="gap">{picked || <span className="sr-only">gap</span>}</span>
          {ex.after}
        </p>
        <p className="meaning">{ex.en}</p>
      </div>
      <Options
        {...ex}
        lang="es"
        locked={locked}
        onAnswer={(a) => {
          setPicked(a)
          onAnswer(a)
        }}
      />
    </>
  )
}

function Build({ ex, locked, onAnswer }: Props<'build'>) {
  const [picked, setPicked] = useState<number[]>([])
  const lang = ex.from === 'es' ? 'en' : 'es'
  const change = (next: number[]) => {
    setPicked(next)
    onAnswer(next.length ? next.map((i) => ex.tiles[i]).join(' ') : null)
  }
  return (
    <>
      <Title>{ex.from === 'audio' ? 'Build what you hear' : `Say it in ${lang === 'en' ? 'English' : 'Spanish'}`}</Title>
      <Prompt from={ex.from} text={ex.prompt} slowable />
      <div className="answer-line" role="group" aria-label="Your answer" lang={lang}>
        {picked.map((i) => (
          <button key={i} type="button" className="word" disabled={locked} aria-label={`Remove ${ex.tiles[i]}`} onClick={() => change(picked.filter((p) => p !== i))}>
            {ex.tiles[i]}
          </button>
        ))}
      </div>
      <div className="bank" role="group" aria-label="Words" lang={lang}>
        {ex.tiles.map((tile, i) => (
          <button key={i} type="button" className={picked.includes(i) ? 'word used' : 'word'} disabled={locked || picked.includes(i)} onClick={() => change([...picked, i])}>
            {tile}
          </button>
        ))}
      </div>
    </>
  )
}

const ACCENTS = ['á', 'é', 'í', 'ó', 'ú', 'ñ']

function Type({ ex, locked, onAnswer }: Props<'type'>) {
  const [value, setValue] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const change = (next: string) => {
    setValue(next)
    onAnswer(next.trim() ? next : null)
  }
  const insert = (letter: string) => {
    const el = input.current!
    const at = el.selectionStart ?? value.length
    change(value.slice(0, at) + letter + value.slice(el.selectionEnd ?? at))
    el.focus()
    requestAnimationFrame(() => el.setSelectionRange(at + 1, at + 1))
  }
  return (
    <>
      <Title>Write it in Spanish</Title>
      <Prompt from="en" text={ex.prompt} />
      <input
        ref={input}
        className="field"
        lang="es"
        value={value}
        readOnly={locked}
        onChange={(e) => change(e.target.value)}
        aria-label="Your answer in Spanish"
        placeholder="In Spanish"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
      />
      <div className="accents" role="group" aria-label="Accented letters">
        {ACCENTS.map((a) => (
          // Keeping the focus in the field keeps the keyboard open.
          <button key={a} type="button" disabled={locked} onPointerDown={(e) => e.preventDefault()} onClick={() => insert(a)}>
            {a}
          </button>
        ))}
      </div>
    </>
  )
}

function Match({ ex, onAnswer }: Props<'match'>) {
  const [left, setLeft] = useState<string>()
  const [right, setRight] = useState<string>()
  const [done, setDone] = useState<string[]>([])
  const [miss, setMiss] = useState(false)

  const settle = (l?: string, r?: string) => {
    setMiss(false)
    if (!l || !r) {
      setLeft(l)
      setRight(r)
      return
    }
    const pair = ex.pairs.find((p) => p.es === l)!
    if (pair.en === r) {
      const next = [...done, l]
      setDone(next)
      setLeft(undefined)
      setRight(undefined)
      if (next.length === ex.pairs.length) onAnswer('done')
    } else {
      setLeft(l)
      setRight(r)
      setMiss(true)
    }
  }
  const cell = (text: string, side: 'es' | 'en') => {
    const isDone = done.some((d) => d === text || ex.pairs.find((p) => p.es === d)?.en === text)
    const active = (side === 'es' ? left : right) === text
    return (
      <button
        key={text}
        type="button"
        lang={side}
        disabled={isDone}
        aria-pressed={active}
        className={`option ${isDone ? 'matched' : active && miss ? 'wrong' : ''}`}
        onClick={() => {
          if (side === 'es') speak(text)
          // After a miss the next tap starts a fresh pair.
          if (side === 'es') settle(text, miss ? undefined : right)
          else settle(miss ? undefined : left, text)
        }}
      >
        {text}
      </button>
    )
  }
  return (
    <>
      <Title>Match the pairs</Title>
      <div className="match">
        <div>{ex.left.map((t) => cell(t, 'es'))}</div>
        <div>{ex.right.map((t) => cell(t, 'en'))}</div>
      </div>
      <p className="sr-only" role="status">{miss ? 'Not a pair, try again' : `${done.length} of ${ex.pairs.length} matched`}</p>
    </>
  )
}

export function ExerciseView({ ex, locked, onAnswer }: { ex: Exercise; locked: boolean; onAnswer: (answer: string | null) => void }) {
  const rest = { locked, onAnswer }
  switch (ex.kind) {
    case 'tip':
      return <Tip ex={ex} />
    case 'learn':
      return <Learn ex={ex} {...rest} />
    case 'choose':
      return <Choose ex={ex} {...rest} />
    case 'match':
      return <Match ex={ex} {...rest} />
    case 'build':
      return <Build ex={ex} {...rest} />
    case 'gap':
      return <Gap ex={ex} {...rest} />
    case 'type':
      return <Type ex={ex} {...rest} />
  }
}
