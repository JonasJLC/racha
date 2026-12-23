import { useSpeechProblem, type SpeechProblem } from '../lib/speech.ts'

const PROBLEMS: Record<SpeechProblem, string> = {
  unsupported: 'Denne browser kan ikke læse op.',
  'no-start': 'Lyden kom ikke i gang. Tryk igen, eller luk appen helt, og åbn den igen.',
}

export function SpeechNotice() {
  const problem = useSpeechProblem()
  return (
    <p role="status" className="toast">
      {problem && PROBLEMS[problem]}
    </p>
  )
}
