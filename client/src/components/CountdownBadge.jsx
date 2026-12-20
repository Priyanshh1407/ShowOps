import { useEffect, useState } from 'react';
import { fmtDuration } from '../lib.js';

// Counts down locally from `seconds`, and starts again whenever the value or `resetKey`
// changes (the cue pointer moved, or the incident list did). 0 reads "NOW".
export default function CountdownBadge({ seconds, resetKey, className = '' }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (seconds == null) return undefined;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [seconds, resetKey]);

  if (seconds == null) return <span className={`num text-dim ${className}`}>none</span>;
  const tone = left <= 120 ? 'text-crit' : left <= 600 ? 'text-warn' : 'text-paper';
  return (
    <span className={`num font-medium ${tone} ${className}`}>
      {left === 0 ? 'NOW' : fmtDuration(left)}
    </span>
  );
}
