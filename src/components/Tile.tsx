/**
 * One azulejo. The motif sits in the corners, so a rosette only closes where four laid tiles meet:
 * days in a row join into a pattern and a missed day breaks it. A frozen day carries the same motif
 * in outline: it holds the pattern together without being a painted tile.
 */
export function Tile({ state }: { state: 'laid' | 'frozen' | 'today' | 'missed' | 'ahead' }) {
  if (state !== 'laid' && state !== 'frozen') return <span className={`tile ${state}`} aria-hidden="true" />
  return (
    <svg className={`tile ${state}`} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" className="glaze" />
      {[0, 90, 180, 270].map((turn) => (
        <g key={turn} transform={`rotate(${turn} 24 24)`}>
          <path d="M0 0h20A20 20 0 010 20z" className="cobalt" />
          <path d="M0 0h14A14 14 0 010 14z" className="glaze" />
          <path d="M0 0h8.5A8.5 8.5 0 010 8.5z" className="yolk" />
          <path d="M24 24c-4-3-4-8 0-12c4 4 4 9 0 12z" className="cobalt" />
        </g>
      ))}
    </svg>
  )
}
