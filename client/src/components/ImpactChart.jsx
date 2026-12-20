import { fmtDuration } from '../lib.js';

const H = 188;

// One bar per remaining cue: how much of that cue's fixtures the open incidents take away.
// Red = blocked, amber = degraded, grey = untouched.
export default function ImpactChart({
  cues,
  shares,
  currentCue,
  nextAffected,
  firstBlocked,
  secondsToNext,
  secondsToBlocked,
}) {
  if (!cues.length) return null;
  const first = cues[0].number;
  const pct = (n) => `${((n - first + 0.5) / cues.length) * 100}%`;
  const step = cues.length > 80 ? 20 : cues.length > 30 ? 10 : 5;
  const ticks = cues.filter((c) => c.number % step === 0 || c.number === first);

  const notes = [];
  if (nextAffected && nextAffected.number !== firstBlocked?.number)
    notes.push({
      n: nextAffected.number,
      text: `CUE ${nextAffected.number} · ${fmtDuration(secondsToNext)}`,
      tone: 'text-warn',
    });
  if (firstBlocked)
    notes.push({
      n: firstBlocked.number,
      text: `CUE ${firstBlocked.number} BLOCKED · ${fmtDuration(secondsToBlocked)}`,
      tone: 'text-crit',
    });

  return (
    <div>
      <div
        className="relative mt-9 border-b border-faint"
        style={{
          height: H,
          background: `repeating-linear-gradient(to top, transparent 0 ${H / 4 - 1}px, var(--color-rule) ${H / 4 - 1}px ${H / 4}px)`,
        }}
        role="img"
        aria-label="Share of each upcoming cue's fixtures lost to open incidents"
      >
        <span className="num absolute -top-3.5 left-0 text-[10px] text-dim">100%</span>
        <span className="num absolute left-0 text-[10px] text-dim" style={{ top: H / 2 - 14 }}>
          50%
        </span>
        <div
          className={`absolute inset-0 flex items-end ${cues.length > 80 ? 'gap-px' : 'gap-[3px]'}`}
        >
          {cues.map((c) => {
            const v = shares[c.number] || 0;
            const color = c.status === 'blocked' ? 'bg-crit' : v ? 'bg-warn' : 'bg-faint';
            return (
              <i
                key={c.number}
                title={`Cue ${c.number}: ${Math.round(v * 100)}% of fixtures lost (${c.status})`}
                className={`block flex-1 ${color} ${c.number === currentCue ? 'shadow-[0_5px_0_0_var(--color-paper)]' : ''}`}
                style={{ height: v ? Math.max(6, v * H) : 3 }}
              />
            );
          })}
        </div>
        {notes.map((n) => (
          <div
            key={n.n}
            className={`num absolute -top-8 -translate-x-1/2 text-center text-[11px] font-medium whitespace-nowrap ${n.tone}`}
            style={{ left: pct(n.n) }}
          >
            {n.text}
            <span className="mx-auto mt-0.5 block h-3 w-px bg-current" />
          </div>
        ))}
      </div>
      <div className="num relative mt-1.5 h-4 text-[10px] text-dim">
        {ticks.map((c) => (
          <span
            key={c.number}
            className="absolute -translate-x-1/2"
            style={{ left: pct(c.number) }}
          >
            {c.number}
          </span>
        ))}
      </div>
    </div>
  );
}
