import { useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { Btn, Tape } from './ui.jsx';
import { useEscape } from '../hooks/useEscape.js';

const byCode = (a, b) => a.code.localeCompare(b.code, undefined, { numeric: true });
const mmss = (sec) =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

// Add a cue, or edit one. A cue lists the fixtures it uses; "critical" ones are those it cannot run without.
export default function CueFormModal({ show, cues, equipment, cue = null, onClose, onSaved }) {
  const last = cues[cues.length - 1];
  const [number, setNumber] = useState(cue ? String(cue.number) : String((last?.number || 0) + 1));
  const [label, setLabel] = useState(cue?.label || '');
  const [start, setStart] = useState(
    cue
      ? String(cue.startOffsetSec)
      : String(
          last
            ? last.startOffsetSec +
                (cues.length > 1 ? last.startOffsetSec - cues[cues.length - 2].startOffsetSec : 120)
            : 0,
        ),
  );
  const [fixtures, setFixtures] = useState(() => new Set(cue?.fixtures || []));
  const [critical, setCritical] = useState(() => new Set(cue?.criticalFixtures || []));
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  useEscape(onClose, busy);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState(null);
  const lock = useRef(false);

  const usable = useMemo(
    () => equipment.filter((e) => e.type === 'fixture' || e.type === 'led_wall').sort(byCode),
    [equipment],
  );
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return usable.filter(
      (e) => !q || e.code.toLowerCase().includes(q) || e.name.toLowerCase().includes(q),
    );
  }, [usable, filter]);

  const toggle = (set, setter, id) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  };
  const toggleFixture = (id) => {
    toggle(fixtures, setFixtures, id);
    if (fixtures.has(id) && critical.has(id)) {
      const c = new Set(critical);
      c.delete(id);
      setCritical(c);
    }
  };
  const selectShown = () => setFixtures(new Set([...fixtures, ...shown.map((e) => e._id)]));
  const clearShown = () => {
    const ids = new Set(shown.map((e) => e._id));
    setFixtures(new Set([...fixtures].filter((f) => !ids.has(f))));
    setCritical(new Set([...critical].filter((f) => !ids.has(f))));
  };

  const num = Number(number);
  const off = Number(start);
  const valid = Number.isInteger(num) && num >= 1 && label.trim() && start !== '' && off >= 0;

  async function run(fn) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
      onSaved();
    } catch (e) {
      setError(e);
      lock.current = false;
      setBusy(false);
    }
  }

  const save = (e) => {
    e.preventDefault();
    if (!valid) return;
    const body = {
      number: num,
      label: label.trim(),
      startOffsetSec: off,
      fixtures: [...fixtures],
      criticalFixtures: [...critical],
    };
    run(() => (cue ? api.updateCue(cue._id, body) : api.createCue(show._id, body)));
  };

  const input =
    'mt-1.5 w-full rounded-[2px] border border-rule bg-ink px-3 py-2 text-sm placeholder:text-faint';
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <form
        onSubmit={save}
        className="panel enter w-full max-w-3xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cue-title"
      >
        <h2 id="cue-title" className="font-display text-3xl font-extrabold tracking-wide">
          {cue ? `Edit cue ${cue.number}` : 'Add cue'}
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[90px_1fr_130px]">
          <label>
            <span className="eyebrow">Number</span>
            <input
              className={`${input} num`}
              inputMode="numeric"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
          </label>
          <label>
            <span className="eyebrow">Label</span>
            <input
              autoFocus
              className={input}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={120}
              placeholder="Song 3 chorus"
            />
          </label>
          <label>
            <span className="eyebrow">Starts at (s)</span>
            <input
              className={`${input} num`}
              inputMode="numeric"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
            <span className="num text-[11px] text-dim">
              T+{Number.isFinite(off) ? mmss(off) : '--:--'}
            </span>
          </label>
        </div>

        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">
              Fixtures · <span className="num text-paper">{fixtures.size}</span> in cue,{' '}
              <span className="num text-crit">{critical.size}</span> critical
            </p>
          </div>
          <div className="flex gap-2 text-xs">
            <button type="button" className="eyebrow hover:text-paper" onClick={selectShown}>
              Select shown
            </button>
            <button type="button" className="eyebrow hover:text-paper" onClick={clearShown}>
              Clear shown
            </button>
          </div>
        </div>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter, e.g. PAR or MH-1"
          aria-label="Filter fixtures"
          className={input}
        />
        <ul className="mt-2 h-56 overflow-y-auto border border-rule">
          {shown.map((e) => {
            const inCue = fixtures.has(e._id);
            return (
              <li
                key={e._id}
                className="flex items-center gap-3 border-b border-rule px-3 py-1 text-sm last:border-b-0"
              >
                <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#ece6d8]"
                    checked={inCue}
                    onChange={() => toggleFixture(e._id)}
                  />
                  <Tape department={e.department} />
                  <span className="num w-24">{e.code}</span>
                  <span className="truncate text-dim">{e.name}</span>
                </label>
                <label
                  className={`flex items-center gap-1.5 text-xs ${inCue ? 'text-crit' : 'opacity-30'}`}
                >
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-[#ff4b4b]"
                    disabled={!inCue}
                    checked={critical.has(e._id)}
                    onChange={() => toggle(critical, setCritical, e._id)}
                  />
                  critical
                </label>
              </li>
            );
          })}
          {!shown.length && (
            <li className="p-4 text-sm text-dim">No fixture matches “{filter}”.</li>
          )}
        </ul>

        {error && (
          <p className="enter mt-4 border border-crit/60 bg-crit/10 p-3 text-sm" role="alert">
            {error.code === 'DUPLICATE' ? `Cue ${num} already exists in this show.` : error.message}
          </p>
        )}

        <div className="mt-5 flex items-center gap-2 border-t border-rule pt-4">
          {cue &&
            (confirmDelete ? (
              <Btn
                type="button"
                variant="danger"
                busy={busy}
                busyLabel="Deleting…"
                onClick={() => run(() => api.deleteCue(cue._id))}
              >
                Really delete cue {cue.number}
              </Btn>
            ) : (
              <Btn
                type="button"
                variant="danger"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Delete cue
              </Btn>
            ))}
          <span className="flex-1" />
          <Btn type="button" onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn
            type="submit"
            variant="primary"
            busy={busy && !confirmDelete}
            busyLabel="Saving…"
            disabled={!valid || (busy && confirmDelete)}
          >
            {cue ? 'Save cue' : 'Add cue'}
          </Btn>
        </div>
      </form>
    </div>
  );
}
