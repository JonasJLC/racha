import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Exercise } from '../engine/session.ts'
import { speak, useIsSaying } from '../lib/speech.ts'
import { Speaker } from './icons.tsx'

type Of<K extends Exercise['kind']> = Extract<Exercise, { kind: K }>

/** Every exercise reports its current answer, or null while there is nothing to check yet. */
type Props<K extends Exercise['kind']> = { ex: Of<K>; locked: boolean; onAnswer: (answer: string | null) => void }

/** The one button that says something. It is filled while its text is heard. hidden: the text is the answer, so it is not given away. */
export function Say({ text, big, hidden }: { text: string; big?: boolean; hidden?: boolean }) {
  const isSaying = useIsSaying(text)
  return (
    <button
      type="button"
      className={`say${big ? ' big' : ''}${isSaying ? ' saying' : ''}`}
      onClick={() => void speak(text, { isTapped: true })}
      aria-label={hidden ? 'Afspil igen' : `Lyt: ${text}`}
    >
      <Speaker size={big ? 34 : 22} />
    </button>
  )
}

/** For what is there to be heard: it plays by itself, and can be played again or slower. */
function Listen({ text, hidden }: { text: string; hidden?: boolean }) {
  useEffect(() => void speak(text), [text])
  return (
    <div className="listen">
      <Say text={text} big hidden={hidden} />
      <button type="button" className="quiet" onClick={() => void speak(text, { slower: true, isTapped: true })}>
        Langsommere
      </button>
    </div>
  )
}

function Prompt({ from, text }: { from: 'es' | 'da' | 'audio'; text: string }) {
  if (from === 'audio') return <Listen text={text} hidden />
  return (
    <div className="prompt">
      {from === 'es' && <Say text={text} />}
      <p lang={from}>{text}</p>
    </div>
  )
}

export function Title({ children, lang }: { children: ReactNode; lang?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // Moves VoiceOver to each new exercise.
  useEffect(() => ref.current?.focus(), [])
  return (
    <h1 ref={ref} tabIndex={-1} lang={lang}>
      {children}
    </h1>
  )
}

function Options({ options, answer, locked, onAnswer }: { options: string[]; answer: string; locked: boolean; onAnswer: (a: string) => void }) {
  const [picked, setPicked] = useState<string>()
  return (
    <div className="options" role="group" aria-label="Svar">
      {options.map((o) => (
        <button
          key={o}
          type="button"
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

function Tip({ ex }: { ex: Of<'tip'> }) {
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
  const { es, da, note } = ex.word
  return (
    <>
      <Title>Nyt ord</Title>
      <div className="learn">
        <Listen text={es} />
        <p className="learn-es" lang="es">{es}</p>
        <p className="learn-da">{da}</p>
        {ex.example && (
          <div className="example">
            <Say text={ex.example.es} />
            <p>
              <span lang="es">{ex.example.es}</span>
              <span className="sub">{ex.example.da}</span>
            </p>
          </div>
        )}
        {note && <p className="note">{note}</p>}
      </div>
    </>
  )
}

function Choose({ ex, locked, onAnswer }: Props<'choose'>) {
  return (
    <>
      <Title>{ex.from === 'audio' ? 'Hvad hører du?' : 'Hvad betyder det?'}</Title>
      <Prompt from={ex.from} text={ex.es} />
      <Options {...ex} locked={locked} onAnswer={onAnswer} />
    </>
  )
}

function Build({ ex, locked, onAnswer }: Props<'build'>) {
  const [picked, setPicked] = useState<number[]>([])
  const change = (next: number[]) => {
    setPicked(next)
    onAnswer(next.length ? next.map((i) => ex.tiles[i]).join(' ') : null)
  }
  return (
    <>
      <Title>{ex.from === 'audio' ? 'Byg det, du hører' : 'Sig det på spansk'}</Title>
      <Prompt from={ex.from} text={ex.prompt} />
      <div className="answer-line" role="group" aria-label="Dit svar" lang="es">
        {picked.map((i) => (
          <button key={i} type="button" className="word" disabled={locked} aria-label={`Fjern ${ex.tiles[i]}`} onClick={() => change(picked.filter((p) => p !== i))}>
            {ex.tiles[i]}
          </button>
        ))}
      </div>
      <div className="bank" role="group" aria-label="Ord" lang="es">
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
      <Title>Skriv det på spansk</Title>
      <Prompt from="da" text={ex.prompt} />
      <input
        ref={input}
        className="field"
        lang="es"
        value={value}
        readOnly={locked}
        onChange={(e) => change(e.target.value)}
        aria-label="Dit svar på spansk"
        placeholder="På spansk"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
      />
      <div className="accents" role="group" aria-label="Bogstaver med accent">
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

function Speak({ ex }: Props<'speak'>) {
  return (
    <>
      <Title>Lyt, og sig det højt</Title>
      <div className="learn">
        <Listen text={ex.es} />
        <p className="learn-es" lang="es">{ex.es}</p>
        <p className="learn-da">{ex.da}</p>
        <p className="note">Sig det gerne to gange. Din udtale bliver ikke tjekket endnu.</p>
      </div>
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
    case 'build':
      return <Build ex={ex} {...rest} />
    case 'type':
      return <Type ex={ex} {...rest} />
    case 'speak':
      return <Speak ex={ex} {...rest} />
  }
}
