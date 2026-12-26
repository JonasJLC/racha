import { fold } from './text.ts'

/** Tells apart texts that only differ in accents or signs, such as él and el. FNV-1a, 32 bits. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** The file in `public/voice` where a Spanish text is said. Plain letters only, so it is safe in any file system or address. */
export const clipName = (es: string) =>
  `${fold(es.toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${hash(es)}.mp3`
