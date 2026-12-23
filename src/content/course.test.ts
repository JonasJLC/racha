import { expect, test } from 'vitest'
import { exampleFor } from '../engine/session.ts'
import { isName, singulars, tokens } from '../engine/text.ts'
import { course, sentences, words } from './course.ts'

test('every sentence uses only words taught by then', () => {
  const known = new Set<string>()
  const unknown: string[] = []
  for (const unit of course) {
    const plurals = course.indexOf(unit) >= 4 // taught in the tip of unit 5
    for (const lesson of unit.lessons) {
      for (const word of lesson.words) for (const t of tokens(word.es)) known.add(t)
      for (const s of lesson.sentences)
        for (const t of tokens(s.es))
          if (!isName(t) && !(plurals ? singulars(t) : [t]).some((x) => known.has(x))) unknown.push(`${lesson.id}: ${t}`)
    }
  }
  expect(unknown).toEqual([])
})

test('ids and translations are unique, so review history, prompts and multiple choice are unambiguous', () => {
  const lists = [
    course.flatMap((u) => u.lessons).map((l) => l.id),
    words.map((w) => w.es),
    words.map((w) => w.da),
    sentences.map((s) => s.es),
    sentences.map((s) => s.da),
  ]
  for (const list of lists) expect(list.filter((x, i) => list.indexOf(x) !== i)).toEqual([])
})

test('every word can be shown in a sentence', () => {
  expect(words.filter((w) => !exampleFor(w, new Set())).map((w) => w.es)).toEqual([])
})
