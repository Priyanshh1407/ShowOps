import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { CUE_TYPES, removeEquipment, wireItem } from '../equipmentOps.js';
import { useEscape } from '../hooks/useEscape.js';
import { Btn, Tape } from './ui.jsx';

const field =
  'mt-1.5 w-full rounded-[2px] border border-rule bg-ink px-3 py-2 text-sm placeholder:text-faint';
const POWER_TYPES = ['dimmer', 'power', 'led_processor', 'dmx'];
const mmss = (sec) =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

// Swap one fixture for another across several cues, in three questions:
// (0 which fixture, if not already chosen) 1 which cues, 2 swap in what and what powers it.
export default function SwapFixtureModal({ show, equipment, fixture, onClose, onDone }) {
  const [step, setStep] = useState(fixture ? 'cues' : 'fixture');
  const [from, setFrom] = useState(fixture);
  const [cues, setCues] = useState(null);
  const [chosen, setChosen] = useState(() => new Set());
  const [filter, setFilter] = useState('');
  const [mode, setMode] = useState('existing'); // existing | new
  const [toId, setToId] = useState('');
  const [form, setForm] = useState({ code: '', name: '', zone: '', x: '', y: '' });
  const [poweredBy, setPoweredBy] = useState('');
  const [removeOld, setRemoveOld] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const lock = useRef(false);
  useEscape(() => (result ? onDone(result.toId) : onClose()), busy);

  useEffect(() => {
    let live = true;
    api
      .listCues(show._id)
      .then((list) => {
        if (!live) return;
        setCues(list);
        // Default: every cue that uses it, so the common case is one click.
        if (fixture)
          setChosen(
            new Set(list.filter((c) => c.fixtures.includes(fixture._id)).map((c) => c._id)),
          );
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [show._id, fixture]);

  const byId = useMemo(() => new Map(equipment.map((e) => [e._id, e])), [equipment]);
  const cueCount = useMemo(() => {
    const n = new Map();
    (cues || []).forEach((c) => c.fixtures.forEach((id) => n.set(id, (n.get(id) || 0) + 1)));
    return n;
  }, [cues]);
  const myCues = useMemo(
    () => (cues && from ? cues.filter((c) => c.fixtures.includes(from._id)) : []),
    [cues, from],
  );

  // Everything that could power a fixture: dimmers, distros, processors, plus anything that already
  // powers some fixture. The old fixture's own feeders go first, tagged, since that is the safe default.
  const powerOptions = useMemo(() => {
    if (!from) return [];
    const mine = new Set(equipment.filter((e) => e.feeds.includes(from._id)).map((e) => e._id));
    return equipment
      .filter(
        (e) =>
          e._id !== from._id &&
          (POWER_TYPES.includes(e.type) ||
            e.feeds.some((id) => CUE_TYPES.includes(byId.get(id)?.type))),
      )
      .map((e) => ({
        item: e,
        same: mine.has(e._id),
        powers: e.feeds.filter((id) => CUE_TYPES.includes(byId.get(id)?.type)).length,
      }))
      .sort(
        (a, b) =>
          b.same - a.same || a.item.code.localeCompare(b.item.code, undefined, { numeric: true }),
      );
  }, [equipment, from, byId]);

  const replacements = useMemo(
    () =>
      equipment
        .filter((e) => CUE_TYPES.includes(e.type) && e._id !== from?._id && e.status !== 'failed')
        .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })),
    [equipment, from],
  );
  const feederOf = (e) =>
    equipment
      .filter((p) => p.feeds.includes(e._id))
      .map((p) => p.code)
      .join(', ') || 'nothing';

  function pickFixture(e) {
    setFrom(e);
    setChosen(new Set(cues.filter((c) => c.fixtures.includes(e._id)).map((c) => c._id)));
    setStep('cues');
  }
  function toWith() {
    if (!poweredBy) {
      const first = powerOptions.find((o) => o.same) || null;
      setPoweredBy(first ? first.item._id : '');
    }
    if (!form.zone && from) {
      setForm((f) => ({
        ...f,
        zone: from.zone || '',
        x: from.position ? String(Math.min(100, from.position.x + 2)) : '',
        y: from.position ? String(from.position.y) : '',
      }));
    }
    setStep('with');
  }

  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    let target = toId;
    try {
      if (mode === 'new') {
        const hasX = form.x.trim() !== '';
        const hasY = form.y.trim() !== '';
        if (hasX !== hasY)
          throw new Error('Give both x and y for a stage position, or leave both empty');
        if (!poweredBy) throw new Error('Choose what powers the new fixture');
        const created = await api.createEquipment(show._id, {
          code: form.code.trim(),
          name: form.name.trim(),
          type: from.type,
          department: from.department,
          zone: form.zone.trim() || null,
          position: hasX ? { x: Number(form.x), y: Number(form.y) } : null,
          feeds: [],
          backup: null,
        });
        target = created._id;
        await wireItem(created._id, [poweredBy], equipment);
      }
      const swapped = await api.swapFixture(show._id, {
        fromId: from._id,
        toId: target,
        cueIds: [...chosen],
      });
      let note = null;
      if (removeOld) {
        try {
          await removeEquipment(from, equipment);
        } catch (e) {
          note = `${from.code} stays in the rig: ${e.message}. It is probably still in cues you did not choose.`;
        }
      }
      setResult({ ...swapped, toId: target, to: byId.get(target)?.code || form.code.trim(), note });
      setStep('done');
    } catch (err) {
      setError(
        err.code === 'DUPLICATE'
          ? `An item with code ${form.code.trim()} already exists. Pick another code, or swap in the existing one.`
          : err.message,
      );
      lock.current = false;
      setBusy(false);
    }
  }

  const newOk = mode === 'new' ? form.code.trim() && form.name.trim() && poweredBy : toId;
  const items = (cues && !from ? equipment : []).filter(
    (e) =>
      CUE_TYPES.includes(e.type) &&
      cueCount.get(e._id) &&
      (e.code + e.name).toLowerCase().includes(filter.toLowerCase()),
  );
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleCue = (id) =>
    setChosen((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div
        className="panel enter w-full max-w-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="swap-title"
      >
        <h2 id="swap-title" className="font-display text-3xl font-extrabold tracking-wide">
          {from ? `Swap ${from.code} in cues` : 'Swap a fixture in cues'}
        </h2>
        <p className="mt-1 text-sm text-dim">
          {step === 'fixture' && 'Step 1 of 3 · Which fixture are you replacing?'}
          {step === 'cues' && `Step ${fixture ? 1 : 2} of ${fixture ? 2 : 3} · In which cues?`}
          {step === 'with' && `Step ${fixture ? 2 : 3} of ${fixture ? 2 : 3} · Swap in what?`}
          {step === 'done' && 'Done'}
        </p>

        {!cues && !error && <p className="mt-6 text-sm text-dim">Loading cues…</p>}

        {cues && step === 'fixture' && (
          <div className="mt-4">
            <input
              autoFocus
              className={field}
              placeholder="Filter, e.g. PAR or MH-1"
              aria-label="Filter fixtures"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <ul className="mt-2 h-56 overflow-y-auto border border-rule">
              {items.map((e) => (
                <li key={e._id}>
                  <button
                    onClick={() => pickFixture(e)}
                    className="flex w-full items-center gap-2.5 border-b border-rule px-3 py-1.5 text-left text-sm hover:bg-panel2"
                  >
                    <Tape department={e.department} />
                    <span className="num w-24 shrink-0">{e.code}</span>
                    <span className="truncate text-dim">{e.name}</span>
                    <span className="num ml-auto text-xs text-dim">{cueCount.get(e._id)} cues</span>
                  </button>
                </li>
              ))}
              {!items.length && <li className="p-4 text-sm text-dim">No fixture matches.</li>}
            </ul>
          </div>
        )}

        {cues && step === 'cues' && from && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="num text-dim">
                {from.code} is in {myCues.length} cue{myCues.length === 1 ? '' : 's'} ·{' '}
                {chosen.size} chosen
              </span>
              <span className="flex gap-4">
                <button
                  className="eyebrow hover:text-paper"
                  onClick={() => setChosen(new Set(myCues.map((c) => c._id)))}
                >
                  All
                </button>
                <button className="eyebrow hover:text-paper" onClick={() => setChosen(new Set())}>
                  None
                </button>
              </span>
            </div>
            <ul className="h-64 overflow-y-auto border border-rule">
              {myCues.map((c) => (
                <li key={c._id}>
                  <label className="flex cursor-pointer items-center gap-3 border-b border-rule px-3 py-1.5 text-sm hover:bg-panel2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#ece6d8]"
                      checked={chosen.has(c._id)}
                      onChange={() => toggleCue(c._id)}
                    />
                    <span className="num w-10">{c.number}</span>
                    <span className="truncate">{c.label}</span>
                    <span className="num ml-auto text-xs text-dim">
                      {c.criticalFixtures.includes(from._id) && (
                        <b className="mr-3 font-medium text-crit">critical</b>
                      )}
                      T+{mmss(c.startOffsetSec)}
                    </span>
                  </label>
                </li>
              ))}
              {!myCues.length && (
                <li className="p-4 text-sm text-dim">{from.code} is not in any cue.</li>
              )}
            </ul>
          </div>
        )}

        {cues && step === 'with' && from && (
          <div className="mt-4">
            <div className="mb-3 flex gap-2" role="radiogroup" aria-label="Replacement">
              {[
                ['existing', 'A fixture already in the rig'],
                ['new', 'A new fixture'],
              ].map(([k, label]) => (
                <button
                  key={k}
                  role="radio"
                  aria-checked={mode === k}
                  onClick={() => setMode(k)}
                  className={`rounded-[2px] border px-3 py-1.5 text-sm ${mode === k ? 'border-paper bg-paper text-ink' : 'border-rule hover:border-dim'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === 'existing' ? (
              <>
                <span className="eyebrow">Pick one (greyed-out failed items are left out)</span>
                <ul className="mt-1.5 h-56 overflow-y-auto border border-rule">
                  {replacements.map((e) => (
                    <li key={e._id}>
                      <label className="flex cursor-pointer items-center gap-2.5 border-b border-rule px-3 py-1.5 text-sm hover:bg-panel2">
                        <input
                          type="radio"
                          name="to"
                          checked={toId === e._id}
                          onChange={() => setToId(e._id)}
                        />
                        <Tape department={e.department} />
                        <span className="num w-20 shrink-0">{e.code}</span>
                        <span className="truncate text-dim">{e.name}</span>
                        <span className="num ml-auto shrink-0 text-xs text-dim">
                          powered by {feederOf(e)}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-[130px_1fr]">
                  <label className="block">
                    <span className="eyebrow">Code</span>
                    <input
                      autoFocus
                      className={field}
                      value={form.code}
                      onChange={set('code')}
                      maxLength={40}
                      placeholder="PAR-13"
                    />
                  </label>
                  <label className="block">
                    <span className="eyebrow">Name</span>
                    <input
                      className={field}
                      value={form.name}
                      onChange={set('name')}
                      maxLength={120}
                      placeholder="PAR wash 13"
                    />
                  </label>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_90px_90px]">
                  <label className="col-span-2 block sm:col-span-1">
                    <span className="eyebrow">Zone</span>
                    <input
                      className={field}
                      value={form.zone}
                      onChange={set('zone')}
                      maxLength={60}
                    />
                  </label>
                  <label className="block">
                    <span className="eyebrow">Plan x</span>
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={form.x}
                      onChange={set('x')}
                    />
                  </label>
                  <label className="block">
                    <span className="eyebrow">Plan y</span>
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={form.y}
                      onChange={set('y')}
                    />
                  </label>
                </div>
                <p className="eyebrow mt-4">What powers it? Pick one</p>
                <ul className="mt-1.5 h-40 overflow-y-auto border border-rule">
                  {powerOptions.map(({ item: e, same, powers }) => (
                    <li key={e._id}>
                      <label className="flex cursor-pointer items-center gap-2.5 border-b border-rule px-3 py-1.5 text-sm hover:bg-panel2">
                        <input
                          type="radio"
                          name="power"
                          checked={poweredBy === e._id}
                          onChange={() => setPoweredBy(e._id)}
                        />
                        <Tape department={e.department} />
                        <span className="num w-20 shrink-0">{e.code}</span>
                        <span className="truncate text-dim">{e.name}</span>
                        <span className="num ml-auto shrink-0 text-xs text-dim">
                          {same && <b className="mr-2 font-medium text-ok">same as {from.code}</b>}
                          {powers ? `powers ${powers}` : e.type}
                        </span>
                      </label>
                    </li>
                  ))}
                  {!powerOptions.length && (
                    <li className="p-4 text-sm text-dim">
                      Nothing in this rig can power a fixture yet.
                    </li>
                  )}
                </ul>
              </>
            )}

            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#ece6d8]"
                checked={removeOld}
                onChange={(e) => setRemoveOld(e.target.checked)}
              />
              Also remove {from.code} from the rig afterwards
              <span className="text-xs text-dim">(only works if no other cue still uses it)</span>
            </label>
            <p className="num mt-3 border-t border-rule pt-3 text-xs text-dim">
              {from.code} →{' '}
              {mode === 'new'
                ? form.code.trim() || '(new fixture)'
                : byId.get(toId)?.code || '(pick one)'}{' '}
              in {chosen.size} cue{chosen.size === 1 ? '' : 's'}:{' '}
              {myCues
                .filter((c) => chosen.has(c._id))
                .map((c) => c.number)
                .join(', ')}
            </p>
          </div>
        )}

        {step === 'done' && result && (
          <div className="mt-4 text-sm">
            <p className="border border-ok/60 bg-ok/10 p-3" role="status">
              Swapped {from.code} for {result.to} in {result.updated} cue
              {result.updated === 1 ? '' : 's'}: {result.cues.map((c) => c.number).join(', ')}.
            </p>
            {result.note && (
              <p className="mt-3 border border-warn/60 bg-warn/10 p-3" role="alert">
                {result.note}
              </p>
            )}
          </div>
        )}

        {error && (
          <p className="enter mt-4 border border-crit/60 bg-crit/10 p-3 text-sm" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2 border-t border-rule pt-4">
          {step === 'done' ? (
            <Btn variant="primary" onClick={() => onDone(result.toId)}>
              Done
            </Btn>
          ) : (
            <>
              <Btn type="button" onClick={onClose} disabled={busy}>
                Cancel
              </Btn>
              {step === 'with' && (
                <Btn type="button" onClick={() => setStep('cues')} disabled={busy}>
                  Back
                </Btn>
              )}
              {step === 'cues' && (
                <Btn variant="primary" disabled={!chosen.size} onClick={toWith}>
                  Next
                </Btn>
              )}
              {step === 'with' && (
                <Btn
                  variant="primary"
                  busy={busy}
                  busyLabel="Swapping…"
                  disabled={!newOk}
                  onClick={submit}
                >
                  Swap in {chosen.size} cue{chosen.size === 1 ? '' : 's'}
                </Btn>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
