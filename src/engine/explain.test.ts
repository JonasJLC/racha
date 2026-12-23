import { expect, test } from 'vitest'
import { explainText, meaningOf } from './explain.ts'

test.each([
  ['pablo un amigo', 'Pablo es un amigo', 'Der mangler “es”.'],
  ['quiero cafe', 'Quiero un café', 'Der mangler “un”.'],
  ['quiero el agua', 'Quiero agua', '“el” skal ikke med.'],
  ['es pablo un amigo', 'Pablo es un amigo', 'De rigtige ord, men i forkert rækkefølge.'],
  ['el cerveza', 'la cerveza', 'Forkert artikel: her skal der stå “la”.'],
  ['habla inglés', 'Hablo inglés', 'Forkert endelse: “habla” skal være “hablo”.'],
  ['ella es alto', 'Ella es alta', 'Forkert endelse: “alto” skal være “alta”.'],
  ['tengo un perro', 'Tengo un gato', 'Forkert ord: “perro” skal være “gato”.'],
  ['voy hoy', 'Voy mañana', 'Forkert ord: “hoy” betyder “i dag”.'],
  ['la cevrexa', 'la cerveza', 'Stavefejl: “cevrexa” skal være “cerveza”.'],
  ['buenas noches', 'hasta luego', '“buenas noches” betyder “godnat”.'],
  ['quiero un gato', 'Hola, buenos días', 'Det passer ikke helt. Sammenlign med svaret.'],
])('%s for %s', (input, answer, why) => expect(explainText(input, [answer])).toBe(why))

test('explains against the closest accepted answer', () => {
  expect(explainText('trabajo en hoy', ['Hoy trabajo en casa', 'Trabajo en casa hoy'])).toBe('Der mangler “casa”.')
})

test('a wrong choice is explained by its own meaning', () => {
  expect(meaningOf('farvel')).toBe('“farvel” hedder “adiós”.')
})
