import { ai103 } from './ai103.ts'
import { ccdvf } from './ccdvf.ts'
import type { Exam, ExamId } from './types.ts'

export const exams: Exam[] = [ai103, ccdvf]
export const examsById = Object.fromEntries(exams.map((e) => [e.id, e])) as Record<ExamId, Exam>
