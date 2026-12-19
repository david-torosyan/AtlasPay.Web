export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="logo">
      <svg aria-hidden="true" viewBox="0 0 40 36" width="38" height="34" fill="currentColor">
        <path d="M0 34 16 2h8L8.5 34zM25.6 5.5 40 34h-9L21.2 14z" />
        <path d="m13 34 6.9-14L27 34z" opacity=".66" />
      </svg>
      {!compact && 'AtlasPay'}
    </span>
  )
}
