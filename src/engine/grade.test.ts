import { expect, test } from 'vitest'
import { gradeText, withPronounVariants } from './grade.ts'

const known = new Set(['nino', 'nina', 'alto', 'alta', 'perro', 'gato'])
const grade = (input: string, answer: string) => gradeText(input, withPronounVariants(answer), known)

test.each([
  ['eres ana', '¿Eres Ana?', { ok: true }],
  ['tu eres alto', 'Tú eres alto', { ok: true, note: 'accent' }],
  ['Eres alto', 'Tú eres alto', { ok: true }],
  ['Yo no quiero leche', 'No quiero leche', { ok: true }],
  ['yo me llamo Ana', 'Me llamo Ana', { ok: true }],
  ['el nino', 'el niño', { ok: true, note: 'accent' }],
  ['quiero un cafe', 'Quiero un café', { ok: true, note: 'accent' }],
  ['la cervexa', 'la cerveza', { ok: true, note: 'typo' }],
  ['la cevrexa', 'la cerveza', { ok: false }],
  ['la cevreza', 'la cerveza', { ok: true, note: 'typo' }],
  ['la niña', 'el niño', { ok: false }],
  ['la nina', 'la niño', { ok: false }],
  ['habla ingles', 'hablo inglés', { ok: false }],
  ['un cerveza', 'una cerveza', { ok: false }],
  ['madre es Ana', 'Tu madre es Ana', { ok: false }],
  ['', 'hola', { ok: false }],
])('%s for %s', (input, answer, expected) => {
  expect(grade(input, answer)).toEqual(expected)
})
