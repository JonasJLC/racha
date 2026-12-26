import { useState } from 'react'
import { addReport } from '../lib/store.ts'
import { sync } from '../lib/sync.ts'

/** The inside of the "report error" dialog, for Spanish exercises and exam questions alike. */
export function ReportForm({ item, exercise, answer, onClose }: { item: string; exercise: unknown; answer: string | null; onClose: () => void }) {
  const [comment, setComment] = useState('')
  const [sent, setSent] = useState(false)
  if (sent)
    return (
      <>
        <h2 id="report-title">Tak, fejlen er gemt</h2>
        <p>Den bliver sendt, så snart appen er logget ind og på nettet.</p>
        <button type="button" className="primary" onClick={onClose}>
          Tilbage
        </button>
      </>
    )
  const send = () => {
    addReport({ item, exercise, answer, comment: comment.trim() })
    void sync()
    setSent(true)
  }
  return (
    <>
      <h2 id="report-title">Rapportér fejl</h2>
      <p>Øvelsen og dit svar bliver sendt med. Tiden står stille imens.</p>
      <textarea className="field" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Hvad er galt? (valgfrit)" aria-label="Hvad er galt?" />
      <button type="button" className="primary" onClick={send}>
        Send
      </button>
      <button type="button" className="quiet" onClick={onClose}>
        Annullér
      </button>
    </>
  )
}
