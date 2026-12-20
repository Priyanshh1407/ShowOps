// Loading states. The loader is a lighting cue chase: ticks light one after another.

export function CueChase({ small = false, count = 24 }) {
  return (
    <span className={`chase ${small ? 'sm' : ''}`} aria-hidden="true">
      {Array.from({ length: small ? 5 : count }, (_, i) => (
        <i key={i} style={{ animationDelay: `${(i * 1.3) / (small ? 5 : count)}s` }} />
      ))}
    </span>
  );
}

// Full-area loader for a page's first load. After 4 s the wording changes, so a sleeping
// free-tier server is not mistaken for a crash.
export function PageLoader({ label = 'Loading', slow = false }) {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4">
        <CueChase />
        <p className="eyebrow">{slow ? 'Waking the server' : label}</p>
        {slow && (
          <p className="max-w-xs text-center text-sm text-dim">
            This can take up to a minute when the server has been idle.
          </p>
        )}
      </div>
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-[2px] ${className}`} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 3, className = 'h-14' }) {
  return (
    <div className="grid gap-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={className} />
      ))}
    </div>
  );
}
