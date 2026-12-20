import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { Btn, ErrorPanel, SeverityBadge, Tape } from './ui.jsx';
import { CueChase } from './Loader.jsx';
import CountdownBadge from './CountdownBadge.jsx';
import { FAILURE_MODES, defaultMode } from '../lib.js';

const byCode = (a, b) => a.code.localeCompare(b.code, undefined, { numeric: true });

export function Preview({ state }) {
  if (state.idle)
    return <p className="text-sm text-dim">Pick the failed item to see what it takes down.</p>;
  if (state.loading)
    return (
      <div className="flex items-center gap-3 py-6" role="status">
        <CueChase small />
        <span className="eyebrow">Running the blast radius</span>
      </div>
    );
  if (state.error) return <ErrorPanel error={state.error} />;

  const r = state.data;
  const wb = r.withBackup;
  return (
    <div className="enter">
      <div className="flex items-end justify-between">
        <SeverityBadge severity={r.severity} size="lg" />
        <div className="text-right">
          <p className="eyebrow">
            {r.nextAffectedCue ? `Impact at cue ${r.nextAffectedCue}` : 'Impact'}
          </p>
          <CountdownBadge seconds={r.secondsUntilImpact} className="text-2xl" />
        </div>
      </div>
      <dl className="num mt-4 grid grid-cols-3 border border-rule text-center">
        {[
          ['items down', r.affectedEquipment.length],
          ['cues blocked', r.blockedCues.length],
          ['cues degraded', r.degradedCues.length],
        ].map(([k, v]) => (
          <div key={k} className="border-l border-rule px-2 py-2 first:border-l-0">
            <dd className="text-xl">{v}</dd>
            <dt className="text-[10px] tracking-widest text-dim uppercase">{k}</dt>
          </div>
        ))}
      </dl>
      {r.backupSuggested ? (
        <div className="mt-3 border border-ok/50 bg-ok/10 p-3">
          <p className="num text-sm text-ok">Backup {r.backupSuggested} is available</p>
          <p className="mt-0.5 text-[13px] text-dim">
            With the backup: {wb.blockedCues.length} blocked, {wb.degradedCues.length} degraded
            cues. Severity would be {wb.severity}.
          </p>
        </div>
      ) : (
        <p className="mt-3 text-[13px] text-dim">No backup assigned to this item.</p>
      )}
      <ul className="num mt-3 max-h-36 overflow-y-auto border-t border-rule pt-2 text-[12px] leading-relaxed text-dim">
        {r.reasons.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export default function LogIncidentModal({
  show,
  equipment,
  initialEquipmentId = null,
  onClose,
  onCreated,
}) {
  const [filter, setFilter] = useState('');
  const [equipmentId, setEquipmentId] = useState(initialEquipmentId);
  const [mode, setMode] = useState(() =>
    defaultMode(equipment.find((e) => e._id === initialEquipmentId)?.type),
  );
  const [preview, setPreview] = useState({ idle: true });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const lock = useRef(false); // set before React re-renders, so a double click cannot send twice

  const items = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return [...equipment]
      .filter((e) => !q || e.code.toLowerCase().includes(q) || e.name.toLowerCase().includes(q))
      .sort(byCode);
  }, [equipment, filter]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !lock.current && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!equipmentId) return undefined;
    let current = true;
    setPreview({ loading: true });
    api
      .preview(show._id, { equipmentId, failureMode: mode })
      .then((data) => current && setPreview({ data }))
      .catch((error) => current && setPreview({ error }));
    return () => {
      current = false;
    };
  }, [equipmentId, mode, show._id]);

  function pick(item) {
    setEquipmentId(item._id);
    setMode(defaultMode(item.type));
    setSubmitError(null);
  }

  async function submit() {
    if (lock.current || !equipmentId) return;
    lock.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const incident = await api.createIncident(show._id, { equipmentId, failureMode: mode });
      onCreated(incident);
    } catch (error) {
      setSubmitError(error);
      lock.current = false;
      setSubmitting(false);
    }
  }

  const selected = equipment.find((e) => e._id === equipmentId);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && !lock.current && onClose()}
    >
      <div
        className="panel enter w-full max-w-4xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-title"
      >
        <div className="mb-4 flex items-baseline justify-between">
          <h2 id="log-title" className="font-display text-3xl font-extrabold tracking-wide">
            Log incident
          </h2>
          <button className="eyebrow hover:text-paper" onClick={onClose} disabled={submitting}>
            Close · Esc
          </button>
        </div>

        <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
          <div>
            <p className="eyebrow mb-2">1 · What failed</p>
            <input
              autoFocus
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by code or name, e.g. DIM or console"
              aria-label="Filter equipment"
              className="mb-2 w-full rounded-[2px] border border-rule bg-ink px-3 py-2 text-sm placeholder:text-faint"
            />
            <ul className="h-56 overflow-y-auto border border-rule">
              {items.map((e) => (
                <li key={e._id}>
                  <button
                    onClick={() => pick(e)}
                    disabled={e.status === 'failed'}
                    className={`flex w-full items-center gap-2.5 border-b border-rule px-3 py-1.5 text-left text-sm last:border-b-0 disabled:opacity-40 ${
                      e._id === equipmentId ? 'bg-paper text-ink' : 'hover:bg-panel2'
                    }`}
                  >
                    <Tape department={e.department} />
                    <span className="num w-24 shrink-0">{e.code}</span>
                    <span className={`truncate ${e._id === equipmentId ? '' : 'text-dim'}`}>
                      {e.status === 'failed' ? 'already failed · see Open incidents' : e.name}
                    </span>
                  </button>
                </li>
              ))}
              {!items.length && (
                <li className="p-4 text-sm text-dim">Nothing matches “{filter}”.</li>
              )}
            </ul>
            {items.some((e) => e.status === 'failed') && (
              <p className="mt-2 text-xs text-dim">
                Greyed items already have an open incident. Pick another item, or finish that
                incident first.
              </p>
            )}

            <p className="eyebrow mt-4 mb-2">2 · How it failed</p>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Failure mode">
              {FAILURE_MODES.map((m) => (
                <button
                  key={m.id}
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className={`rounded-[2px] border px-3 py-1.5 text-[13px] ${
                    mode === m.id
                      ? 'border-paper bg-paper font-semibold text-ink'
                      : 'border-rule text-dim hover:border-dim'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-rule pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
            <p className="eyebrow mb-2">
              3 · Preview{' '}
              {selected && <span className="num text-paper normal-case">{selected.code}</span>}
            </p>
            <Preview state={equipmentId ? preview : { idle: true }} />
          </div>
        </div>

        {submitError && (
          <p className="enter mt-4 border border-crit/60 bg-crit/10 p-3 text-sm" role="alert">
            {submitError.code === 'ALREADY_FAILED'
              ? `${selected?.code} already has an open incident.`
              : submitError.message}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2 border-t border-rule pt-4">
          <Btn onClick={onClose} disabled={submitting}>
            Cancel
          </Btn>
          <Btn
            variant="primary"
            onClick={submit}
            busy={submitting}
            busyLabel="Logging…"
            disabled={!equipmentId || preview.loading || !!preview.error}
          >
            Log incident
          </Btn>
        </div>
      </div>
    </div>
  );
}
