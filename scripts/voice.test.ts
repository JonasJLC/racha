import { readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import { clipName } from '../src/engine/clip.ts'
import { sentences, words } from '../src/content/course.ts'

const texts = [...words, ...sentences].map((x) => x.es)

test('every text has its own clip name', () => {
  // A word and a sentence may be the same text, and then share the clip.
  expect(new Set(texts.map(clipName)).size).toBe(new Set(texts).size)
  expect(clipName('él')).not.toBe(clipName('el'))
})

test('everything the app says is recorded, and nothing else (run `pnpm voice`)', () => {
  expect(readdirSync('public/voice').sort()).toEqual([...new Set(texts.map(clipName))].sort())
})
