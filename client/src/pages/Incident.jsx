import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import {
  STATUS_ORDER,
  TRANSITIONS,
  fmtAgo,
  fmtClock,
  fmtDuration,
  fmtRanges,
  modeLabel,
} from '../lib.js';
import { Btn, EmptyState, ErrorPanel, SeverityBadge, Tape } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';

const STEP_LABEL = {
  detected: 'Detected',
  acknowledged: 'Acknowledge',
  mitigating: 'Mitigating',
  mitigated: 'Mitigated',
  resolved: 'Resolve',
  reviewed: 'Reviewed',
};

function StatusStepper({ incident, busy, onMove }) {
  const allowed = TRANSITIONS[incident.status];
  const at = STATUS_ORDER.indexOf(incident.status);
  return (
    <ol
      className="grid grid-cols-2 gap-px bg-rule sm:grid-cols-3 lg:grid-cols-6"
      aria-label="Incident status"
    >
      {STATUS_ORDER.map((s, i) => {
        const isCurrent = s === incident.status;
        const isDone = i < at;
        const canMove = allowed.includes(s);
        const stamp = incident.timestamps?.[`${s}At`];
        return (
          <li key={s} className="bg-panel">
            <button
              disabled={!canMove || busy}
              onClick={() => onMove(s)}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex h-full w-full flex-col items-start gap-1 px-3 py-3 text-left transition-colors disabled:cursor-default ${
                isCurrent ? 'bg-paper text-ink' : canMove ? 'hover:bg-panel2' : ''
              } ${!isCurrent && !canMove && !isDone ? 'opacity-40' : ''}`}
            >
              <span className="num text-[10px] tracking-widest uppercase opacity-60">
                {isDone ? 'done' : isCurrent ? 'now' : canMove ? 'next' : `step ${i + 1}`}
              </span>
              <span className="text-[13px] font-semibold">
                {canMove && s === 'mitigating' && incident.status === 'mitigated'
                  ? 'Workaround failed'
                  : STEP_LABEL[s]}
              </span>
              <span className="num text-[11px] opacity-60">{stamp ? fmtClock(stamp) : '—'}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function RunbookChecklist({ incident, busyIndex, onTick }) {
  const { runbook } = incident;
  if (!runbook)
    return (
      <p className="text-sm text-dim">
        No runbook for this kind of failure. Record what you do in the notes below.
      </p>
    );
  const done = new Set((incident.runbookProgress || []).map((p) => p.stepIndex));
  return (
    <div>
      <p className="mb-2 flex items-baseline justify-between">
        <span className="text-[15px] font-semibold">{runbook.title}</span>
        <span className="num text-xs text-dim">
          {done.size}/{runbook.steps.length} steps
        </span>
      </p>
      <ol className="border-t border-rule">
        {runbook.steps.map((text, i) => {
          const isDone = done.has(i);
          return (
            <li key={i} className="border-b border-rule">
              <label
                className={`flex cursor-pointer items-center gap-3 py-2.5 ${isDone ? 'text-dim' : ''}`}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#ece6d8]"
                  checked={isDone}
                  disabled={isDone || busyIndex !== null}
                  onChange={() => onTick(i)}
                />
                <span className="num w-5 text-xs text-dim">{i + 1}</span>
                <span className={isDone ? 'line-through' : ''}>{text}</span>
                {busyIndex === i && <span className="eyebrow ml-auto">saving…</span>}
              </label>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Timeline({ entries }) {
  const sorted = [...entries].sort((a, b) => new Date(a.at) - new Date(b.at));
  const tone = { status: 'bg-paper', note: 'bg-info', runbook_step: 'bg-ok' };
  return (
    <ol className="relative ml-1 border-l border-rule pl-5">
      {sorted.map((e, i) => (
        <li key={i} className="relative pb-3.5 last:pb-0">
          <span
            className={`absolute top-[7px] -left-[25px] h-2 w-2 ${tone[e.kind] || 'bg-faint'}`}
          />
          <p className="num text-[11px] text-dim">
            {fmtClock(e.at)} · {e.kind.replace('_', ' ')}
          </p>
          <p className="text-sm">{e.text}</p>
        </li>
      ))}
    </ol>
  );
}

function ConfirmResolve({ incident, busy, onConfirm, onCancel }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        className="panel enter w-full max-w-md"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <h2 id="confirm-title" className="font-display text-3xl font-extrabold tracking-wide">
          Resolve a SEV1?
        </h2>
        <p className="mt-2 text-sm text-dim">
          This marks <span className="num text-paper">{incident.equipment?.code}</span> as working
          again and closes the incident. Only do this once the show is safe to continue.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn onClick={onCancel} disabled={busy}>
            Not yet
          </Btn>
          <Btn variant="danger" onClick={onConfirm} busy={busy} busyLabel="Resolving…">
            Resolve SEV1
          </Btn>
        </div>
      </div>
    </div>
  );
}

export default function IncidentPage() {
  const { id } = useParams();
  const {
    data: incident,
    error,
    loading,
    slow,
    refetch,
  } = useApi(() => api.getIncident(id), [id], { pollMs: 5000 });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [tickIndex, setTickIndex] = useState(null);
  const [note, setNote] = useState('');
  const [mitigationNote, setMitigationNote] = useState('');
  const [noting, setNoting] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (loading) return <PageLoader label="Loading incident" slow={slow} />;
  if (error && !incident) return <ErrorPanel error={error} onRetry={refetch} />;

  const { equipment: eq, blastRadius: br, liveRadius: live, status } = incident;
  // Codes added to or dropped from the damage since detection, because the rig was changed.
  const added = live ? live.affectedEquipment.filter((c) => !br.affectedEquipment.includes(c)) : [];
  const dropped = live
    ? br.affectedEquipment.filter((c) => !live.affectedEquipment.includes(c))
    : [];
  const open = ['detected', 'acknowledged', 'mitigating', 'mitigated'].includes(status);
  const endAt = incident.timestamps.resolvedAt
    ? new Date(incident.timestamps.resolvedAt).getTime()
    : Date.now();

  async function run(fn) {
    setActionError(null);
    try {
      await fn();
      await refetch();
    } catch (e) {
      setActionError(e);
      if (e.code === 'INVALID_TRANSITION') await refetch(); // someone else moved it: show the real state
    }
  }

  async function move(to) {
    if (to === 'resolved' && incident.severity === 'SEV1' && !confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    const body = { to };
    if (mitigationNote.trim() && (to === 'mitigated' || to === 'resolved'))
      body.note = mitigationNote.trim();
    await run(async () => {
      await api.changeStatus(id, body);
      setMitigationNote('');
    });
    setConfirm(false);
    setBusy(false);
  }

  async function tick(i) {
    setTickIndex(i);
    await run(() => api.tickStep(id, i));
    setTickIndex(null);
  }

  async function submitNote(e) {
    e.preventDefault();
    if (!note.trim() || noting) return;
    setNoting(true);
    await run(async () => {
      await api.addNote(id, note.trim());
      setNote('');
    });
    setNoting(false);
  }

  return (
    <div className="grid gap-7">
      <div>
        <Link to={`/shows/${incident.showId}`} className="eyebrow hover:text-paper">
          ← Dashboard
        </Link>
        <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-3">
          <div className={incident.severity === 'SEV1' && open ? 'blink' : ''}>
            <SeverityBadge severity={incident.severity} size="lg" />
          </div>
          <div>
            <h1 className="num flex items-center gap-2.5 text-3xl font-medium">
              <Tape department={eq?.department} />
              {eq?.code}
              <span className="font-body text-xl font-normal text-dim">
                {modeLabel(incident.failureMode)}
              </span>
            </h1>
            <p className="mt-1 text-sm text-dim">
              {eq?.name} · detected at cue {incident.cueAtDetection} ·{' '}
              {open ? 'open for' : 'lasted'}{' '}
              <span className="num text-paper">
                {fmtAgo(incident.timestamps.detectedAt, endAt)}
              </span>
              {incident.severityOverridden && ' · severity set by hand'}
            </p>
          </div>
        </div>
      </div>

      <section className="panel">
        <h2 className="eyebrow mb-3">Status</h2>
        <StatusStepper incident={incident} busy={busy} onMove={move} />
        {(status === 'mitigating' || status === 'mitigated') && (
          <label className="mt-4 block">
            <span className="eyebrow">What was done (sent with Mitigated or Resolve)</span>
            <textarea
              value={mitigationNote}
              onChange={(e) => setMitigationNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="e.g. Swapped to the spare dimmer, channels re-patched"
              className="mt-1.5 w-full rounded-[2px] border border-rule bg-ink px-3 py-2 text-sm placeholder:text-faint"
            />
          </label>
        )}
        {actionError && (
          <div className="enter mt-4">
            <ErrorPanel
              error={actionError}
              onRetry={actionError.code === 'INVALID_TRANSITION' ? refetch : undefined}
            />
            {actionError.code === 'RESOLVE_PRECONDITION' && (
              <p className="mt-2 text-sm text-dim">
                Tick every runbook step, or write what was done in the box above.
              </p>
            )}
          </div>
        )}
      </section>

      <div className="grid items-start gap-7 lg:grid-cols-2">
        <div className="grid gap-7">
          <section className="panel">
            <h2 className="eyebrow mb-3">Blast radius at detection</h2>
            {(added.length > 0 || dropped.length > 0) && (
              <p className="num mb-3 border border-warn/60 bg-warn/10 p-3 text-xs" role="status">
                The rig changed after this was logged. Right now {live.affectedEquipment.length}{' '}
                items are down
                {added.length > 0 && <> · now also affected: {added.join(', ')}</>}
                {dropped.length > 0 && <> · no longer affected: {dropped.join(', ')}</>}. The
                numbers below are the frozen record from detection.
              </p>
            )}
            <dl className="num grid grid-cols-3 border border-rule text-center">
              {[
                ['items down', br.affectedEquipment.length],
                ['cues blocked', br.blockedCues.length],
                ['cues degraded', br.degradedCues.length],
              ].map(([k, v]) => (
                <div key={k} className="border-l border-rule px-2 py-2.5 first:border-l-0">
                  <dd className="text-2xl">{v}</dd>
                  <dt className="text-[10px] tracking-widest text-dim uppercase">{k}</dt>
                </div>
              ))}
            </dl>
            <p className="num mt-3 text-sm">
              <span className="text-dim">Blocked cues </span>
              <span className="text-crit">{fmtRanges(br.blockedCues)}</span>
            </p>
            <p className="num mt-1 text-sm">
              <span className="text-dim">Degraded cues </span>
              <span className="text-warn">{fmtRanges(br.degradedCues)}</span>
            </p>
            {br.nextAffectedCue != null && (
              <p className="num mt-1 text-sm text-dim">
                First impact: cue {br.nextAffectedCue},{' '}
                {br.secondsUntilImpact === 0
                  ? 'right now'
                  : `${fmtDuration(br.secondsUntilImpact)} after detection`}
              </p>
            )}
            <ul className="num mt-4 max-h-60 overflow-y-auto border-t border-rule pt-3 text-[12px] leading-relaxed text-dim">
              {br.reasons.map((line, i) => (
                <li key={i} className={i === br.reasons.length - 1 ? 'text-paper' : ''}>
                  {line}
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-rule pt-3">
              {br.backupSuggested ? (
                <p className="num text-sm text-ok">
                  Backup suggested: {br.backupSuggested}. Switch to it to clear the impact.
                </p>
              ) : (
                <p className="text-sm text-dim">No backup assigned to this item.</p>
              )}
            </div>
          </section>

          <section className="panel">
            <h2 className="eyebrow mb-3">Runbook</h2>
            <RunbookChecklist incident={incident} busyIndex={tickIndex} onTick={tick} />
          </section>
        </div>

        <section className="panel">
          <h2 className="eyebrow mb-3">Timeline</h2>
          <form onSubmit={submitNote} className="mb-5 flex gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder="Add a note: who you called, what you saw"
              aria-label="Add a note"
              className="min-w-0 flex-1 rounded-[2px] border border-rule bg-ink px-3 py-2 text-sm placeholder:text-faint"
            />
            <Btn type="submit" busy={noting} busyLabel="Adding…" disabled={!note.trim()}>
              Add note
            </Btn>
          </form>
          {incident.timeline.length ? (
            <Timeline entries={incident.timeline} />
          ) : (
            <EmptyState
              title="Nothing logged yet."
              hint="Status changes, notes and ticked steps appear here."
            />
          )}
        </section>
      </div>

      {confirm && (
        <ConfirmResolve
          incident={incident}
          busy={busy}
          onConfirm={() => move('resolved')}
          onCancel={() => setConfirm(false)}
        />
      )}
    </div>
  );
}
