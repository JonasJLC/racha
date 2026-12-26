export type ExamId = 'ai-103' | 'ccdv-f'

export type Question = {
  /** Permanent: the key of the saved answers. */
  id: string
  /** The skill it tests, by id. */
  skill: string
  ask: string
  /** Every right option. With two, the learner is asked to choose two. */
  answers: string[]
  wrong: string[]
  /** Why, in a sentence or two. Shown after every answer. */
  why: string
  /** The documentation it rests on. */
  source: string
}

export type Skill = { id: string; name: string }

export type Domain = {
  id: string
  name: string
  /** Share of the exam in percent. The weights of an exam add up to 100. */
  weight: number
  skills: Skill[]
}

export type Exam = {
  id: ExamId
  /** The exam's code, "AI-103". */
  name: string
  title: string
  /** What it takes to pass, in Danish. */
  pass: string
  /** The official list of skills, and the date of the version followed here. */
  guide: string
  guideDate: string
  domains: Domain[]
  questions: Question[]
}
