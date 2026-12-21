export type Word = {
  /** Spanish, with its article for nouns. Also the word's permanent id: renaming it loses its review history. */
  es: string
  en: string
  note?: string
}

export type Sentence = {
  /** Also the sentence's permanent id, like Word.es. */
  es: string
  en: string
  /** Other Spanish answers to accept. Leaving out or adding yo/tú/nosotros/vosotros is handled by the grader. */
  altEs?: string[]
  altEn?: string[]
}

export type Lesson = { id: string; title: string; words: Word[]; sentences: Sentence[] }

export type Unit = {
  id: string
  title: string
  es: string
  tip: { title: string; body: string[] }
  lessons: Lesson[]
}
