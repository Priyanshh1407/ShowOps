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
  const frac = (n) => (n - first + 0.5) / cues.length;
  const pct = (n) => `${frac(n) * 100}%`;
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

  // Two markers close together would print over each other, so the later one gets a higher row.
  const stacked = notes.length > 1 && Math.abs(frac(notes[1].n) - frac(notes[0].n)) < 0.3;

  return (
    <div className="relative pl-11">
      <div
        className={`relative mt-6 border-b border-faint ${stacked ? 'sm:mt-[60px]' : 'sm:mt-9'}`}
        style={{
          height: H,
          background: `repeating-linear-gradient(to top, transparent 0 ${H / 4 - 1}px, var(--color-rule) ${H / 4 - 1}px ${H / 4}px)`,
        }}
        role="img"
        aria-label="Share of each upcoming cue's fixtures lost to open incidents"
      >
        {[
          ['100%', -6],
          ['50%', H / 2 - 6],
          ['0', H - 6],
        ].map(([label, top]) => (
          <span
            key={label}
            className="num absolute w-9 -translate-x-full pr-1.5 text-right text-[10px] text-dim"
            style={{ top, left: 0 }}
          >
            {label}
          </span>
        ))}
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
        {notes.map((n, idx) => {
          const high = stacked && idx === 1;
          const f = frac(n.n);
          const edge = f < 0.14 ? 'left' : f > 0.86 ? 'right' : 'mid';
          const place = {
            left: 'text-left',
            right: '-translate-x-full text-right',
            mid: '-translate-x-1/2 text-center',
          }[edge];
          const line = { left: '', right: 'ml-auto', mid: 'mx-auto' }[edge];
          return (
            <div
              key={n.n}
              className={`num absolute -top-3 text-[11px] ${high ? 'sm:-top-14' : 'sm:-top-8'} font-medium whitespace-nowrap ${place} ${n.tone}`}
              style={{ left: pct(n.n) }}
            >
              <span className="hidden sm:inline">{n.text}</span>
              <span
                className={`mt-0.5 block h-3 w-px bg-current ${high ? 'sm:h-[38px]' : ''} ${line}`}
              />
            </div>
          );
        })}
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
      {notes.length > 0 && (
        <p className="num mt-3 grid gap-0.5 text-[11px] font-medium sm:hidden">
          {notes.map((n) => (
            <span key={n.n} className={n.tone}>
              {n.text}
            </span>
          ))}
        </p>
      )}
      <p className="num mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-dim">
        <span>
          <i className="mr-1.5 inline-block h-2.5 w-2.5 bg-crit align-baseline" />
          blocked
        </span>
        <span>
          <i className="mr-1.5 inline-block h-2.5 w-2.5 bg-warn align-baseline" />
          degraded
        </span>
        <span>
          <i className="mr-1.5 inline-block h-2.5 w-2.5 bg-faint align-baseline" />
          untouched
        </span>
        <span>
          <i className="mr-1.5 inline-block h-[3px] w-2.5 bg-paper align-middle" />
          current cue
        </span>
      </p>
    </div>
  );
}
