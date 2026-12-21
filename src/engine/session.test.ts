import { expect, test } from 'vitest'
import { lessons } from '../content/course.ts'
import { gradeExercise, lessonSession, reviewSession, sentenceKey, solutionOf, withoutAudio, wordKey, type Exercise } from './session.ts'

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

/** Plain checks rather than expect(): this runs on tens of thousands of exercises. */
function must(ok: boolean, why: string, ex: Exercise) {
  if (!ok) throw new Error(`${why}: ${JSON.stringify(ex)}`)
}

/** Every exercise must be solvable with what is on screen, and have exactly one right option. */
function check(ex: Exercise) {
  if (ex.kind === 'choose' || ex.kind === 'gap') {
    must(new Set(ex.options).size === 4, 'needs four different options', ex)
    const right = ex.options.filter((o) => gradeExercise(ex, o).ok)
    must(right.length === 1 && right[0] === ex.answer, 'needs exactly one right option', ex)
  }
  if (ex.kind === 'gap') must(ex.before.length + ex.answer.length + ex.after.length === ex.es.length, 'gap is misplaced', ex)
  if (ex.kind === 'build') {
    const tiles = ex.tiles.map((t) => t.toLowerCase())
    for (const word of ex.solution.toLowerCase().replace(/[¿?¡!.,]/g, '').split(' ')) {
      const at = tiles.indexOf(word)
      must(at >= 0, `tile "${word}" is missing`, ex)
      tiles.splice(at, 1)
    }
  }
  if (ex.kind === 'build' || ex.kind === 'type') {
    const grade = gradeExercise(ex, solutionOf(ex))
    must(grade.ok && !grade.note, 'its own solution is not accepted', ex)
  }
  if (ex.kind === 'match') must(ex.pairs.length >= 4 && new Set(ex.right).size === ex.pairs.length, 'pairs are ambiguous', ex)
}

test.each(lessons.map((l) => [l.id, l] as const))('lesson %s is solvable for many shuffles', (_, lesson) => {
  for (let seed = 1; seed <= 40; seed++) {
    const session = lessonSession(lesson, { listening: seed % 2 === 0, rng: seeded(seed) })
    session.forEach(check)
    session.map(withoutAudio).forEach((ex) => {
      check(ex)
      must(!('from' in ex) || ex.from !== 'audio', 'still needs audio', ex)
    })
    const tested = new Set(session.flatMap((ex) => ex.items))
    const missing = [...lesson.words.map(wordKey), ...lesson.sentences.map(sentenceKey)].filter((key) => !tested.has(key))
    expect(missing).toEqual([])
  }
})

test('review works at every strength, and ignores items that left the course', () => {
  const keys = lessons.flatMap((l) => [...l.words.map(wordKey), ...l.sentences.map(sentenceKey)])
  for (let box = 0; box <= 6; box++) {
    const session = reviewSession([...keys, 'w:gone'].map((key) => ({ key, box })), { listening: true, rng: seeded(box + 1) })
    expect(session).toHaveLength(keys.length)
    session.forEach(check)
  }
})
