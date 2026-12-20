import { useEffect, useState } from 'react';
import { Btn } from './ui.jsx';
import CountdownBadge from './CountdownBadge.jsx';

// The thing you read from across the room: current cue, what is next, and the controls.
export default function CueHeader({
  show,
  cue,
  total,
  nextAffected,
  secondsToNext,
  busy,
  error,
  onBack,
  onNext,
  onLog,
  onStatus,
  statusBusy,
}) {
  // Ending a show asks twice, so a stray click cannot end it mid-performance.
  const [confirmEnd, setConfirmEnd] = useState(false);
  useEffect(() => {
    if (!confirmEnd) return undefined;
    const t = setTimeout(() => setConfirmEnd(false), 4000);
    return () => clearTimeout(t);
  }, [confirmEnd]);
  const label = show.currentCue === 0 ? 'Pre-show' : cue?.label || '';
  const toGo = Math.max(0, total - show.currentCue);
  return (
    <section className="panel">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="eyebrow">{show.name}</span>
        <span className="eyebrow flex items-center gap-2">
          <span
            className={`inline-block h-2 w-2 ${show.status === 'live' ? 'blink bg-crit' : 'bg-faint'}`}
          />
          {show.status === 'live' ? 'Live' : show.status}
          {onStatus &&
            (show.status === 'live' ? (
              <button
                type="button"
                disabled={statusBusy}
                className={`num ml-2 border px-2 py-0.5 text-[10px] tracking-widest uppercase ${confirmEnd ? 'border-crit text-crit' : 'border-faint text-dim hover:text-paper'}`}
                onClick={() => {
                  if (!confirmEnd) return setConfirmEnd(true);
                  setConfirmEnd(false);
                  return onStatus('ended');
                }}
              >
                {confirmEnd ? 'Confirm end' : 'End show'}
              </button>
            ) : (
              <button
                type="button"
                disabled={statusBusy}
                className="num ml-2 border border-paper px-2 py-0.5 text-[10px] tracking-widest text-paper uppercase hover:bg-paper hover:text-ink"
                onClick={() => onStatus('live')}
              >
                {show.status === 'ended' ? 'Restart show' : 'Go live'}
              </button>
            ))}
        </span>
      </div>
      <div className="font-display text-[172px] leading-[0.8] font-extrabold tracking-tight">
        {show.currentCue}
        <span className="ml-2 font-display text-[28px] font-semibold tracking-wide text-dim">
          / {total}
        </span>
      </div>
      <p className="mt-3 text-[22px] font-semibold">{label}</p>
      <p className="num mt-1 text-xs text-dim">
        {cue
          ? `T+${String(Math.floor(cue.startOffsetSec / 60)).padStart(2, '0')}:${String(cue.startOffsetSec % 60).padStart(2, '0')} · `
          : ''}
        {toGo} cues to go
      </p>

      <div className="mt-4 border-t border-rule pt-3">
        <p className="eyebrow">Next affected cue</p>
        {nextAffected ? (
          <p className="mt-1 flex items-baseline gap-3">
            <span className="num text-lg">Cue {nextAffected.number}</span>
            <span
              className={`num text-xs ${nextAffected.status === 'blocked' ? 'text-crit' : 'text-warn'}`}
            >
              {nextAffected.status}
            </span>
            <CountdownBadge
              seconds={secondsToNext}
              resetKey={show.currentCue}
              className="ml-auto text-2xl"
            />
          </p>
        ) : (
          <p className="mt-1 text-sm text-ok">No upcoming cue is affected.</p>
        )}
      </div>

      <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-2">
        <Btn onClick={onBack} disabled={busy || show.currentCue <= 0} kbd="←">
          Back
        </Btn>
        <Btn variant="primary" onClick={onNext} busy={busy} busyLabel="Moving…" kbd="Space">
          Next cue
        </Btn>
        <Btn className="col-span-2" onClick={onLog} kbd="L">
          Log incident…
        </Btn>
      </div>
      {error && (
        <p className="enter mt-3 text-sm text-crit" role="alert">
          {error.message}
        </p>
      )}
    </section>
  );
}
