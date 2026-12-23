import { NAMES } from '../content/names.ts'

const names = new Set(NAMES.map((n) => n.toLowerCase()))

/** Lowercase without punctuation, accents kept: "¿Eres Ana?" becomes "eres ana". */
export const normalize = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[¿?¡!.,;:"“”()'`´’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Drops accents and ñ, for spotting answers that are right apart from those. */
export const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '')

export const tokens = (text: string) => normalize(text).split(' ').filter(Boolean)

/** How a Spanish word is written on a tile: lowercase, except names. */
export const tileLabels = (text: string) =>
  text
    .replace(/[¿?¡!.,;:"“”()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => (names.has(t.toLowerCase()) ? t : t.toLowerCase()))

export const isName = (token: string) => names.has(token)

/** The word itself and what it could be the plural of. */
export const singulars = (t: string) => [t, t.replace(/s$/, ''), t.replace(/es$/, '')]
