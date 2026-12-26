/**
 * Records what the app says and has no clip for yet, and removes clips that nothing uses any more.
 * Needs ffmpeg, `pip install piper-tts`, and the voice in PIPER_VOICE: see README.md. `--all` records everything again.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { sentences, words } from '../src/content/course.ts'
import { clipName } from '../src/engine/clip.ts'

const FOLDER = 'public/voice'
mkdirSync(FOLDER, { recursive: true })
const wanted = new Map([...words, ...sentences].map(({ es }) => [clipName(es), es]))
const isAll = process.argv.includes('--all')

const existing = new Set(readdirSync(FOLDER))
for (const file of existing) if (!wanted.has(file)) rmSync(`${FOLDER}/${file}`)
const missing = [...wanted].filter(([file]) => isAll || !existing.has(file)).map(([file, text]) => ({ file: `${FOLDER}/${file}`, text }))

console.log(`${missing.length} clips to record`)
if (missing.length) {
  const voice = process.env.PIPER_VOICE
  if (!voice) throw new Error('Set PIPER_VOICE to the .onnx file of a Piper voice')
  const { status } = spawnSync('python3', ['scripts/voice.py', voice], { input: JSON.stringify(missing), stdio: ['pipe', 'inherit', 'inherit'] })
  process.exitCode = status ?? 1
}
