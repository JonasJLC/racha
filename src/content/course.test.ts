import { expect, test } from 'vitest'
import { isName, tokens } from '../engine/text.ts'
import { course, lessons } from './course.ts'

const singulars = (t: string) => [t, t.replace(/s$/, ''), t.replace(/es$/, '')]

test('every sentence uses only words taught by then', () => {
  const known = new Set<string>()
  const unknown: string[] = []
  for (const unit of course) {
    const plurals = course.indexOf(unit) >= 4 // taught in the tip of unit 5
    for (const lesson of unit.lessons) {
      for (const word of lesson.words) for (const t of tokens(word.es)) known.add(t)
      for (const s of lesson.sentences)
        for (const t of [s.es, ...(s.altEs ?? [])].flatMap(tokens))
          if (!isName(t) && !(plurals ? singulars(t) : [t]).some((x) => known.has(x))) unknown.push(`${lesson.id}: ${t}`)
    }
  }
  expect(unknown).toEqual([])
})

test('ids and translations are unique, so review history and multiple choice are unambiguous', () => {
  const words = lessons.flatMap((l) => l.words)
  for (const list of [lessons.map((l) => l.id), words.map((w) => w.es), words.map((w) => w.en), lessons.flatMap((l) => l.sentences).map((s) => s.es)])
    expect(list.filter((x, i) => list.indexOf(x) !== i)).toEqual([])
})
