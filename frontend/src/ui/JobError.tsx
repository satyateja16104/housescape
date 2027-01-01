/** What went wrong with an AI request, and a button to try it again if that can help. */
export function JobError({ error, onRetry }: { error: string; onRetry: (() => void) | null }) {
  if (!error) return null
  return (
    <>
      <p className="issue">{error}</p>
      {onRetry && <button onClick={onRetry}>Try again</button>}
    </>
  )
}
