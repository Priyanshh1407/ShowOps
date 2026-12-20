import { useRef, useState } from 'react';
import { api } from '../api.js';
import { wireItem } from '../equipmentOps.js';
import { Btn } from './ui.jsx';
import { useEscape } from '../hooks/useEscape.js';

const TYPES = [
  'power',
  'dimmer',
  'fixture',
  'console',
  'dmx',
  'led_processor',
  'led_wall',
  'audio',
];
const DEPARTMENTS = ['lighting', 'sound', 'video', 'power'];
const field =
  'mt-1.5 w-full rounded-[2px] border border-rule bg-ink px-3 py-2 text-sm placeholder:text-faint';

// Kinds of item that can send power or signal to something else.
const SOURCE_TYPES = ['power', 'dimmer', 'led_processor', 'dmx', 'console', 'audio'];
const NEW_ZONE = '__new__';

// A free spot beside the other items in a zone, so a new light lands on the stage plan without
// anyone having to work out coordinates. Returns null when the zone has no placed items.
function suggestSpot(zone, equipment, selfId) {
  const placed = equipment.filter((e) => e.zone === zone && e.position && e._id !== selfId);
  if (!placed.length) return null;
  const y = placed.reduce((sum, e) => sum + e.position.y, 0) / placed.length;
  const x = Math.max(...placed.map((e) => e.position.x)) + 4;
  const r = (n) => Math.round(n * 10) / 10;
  return { x: r(x > 98 ? Math.min(...placed.map((e) => e.position.x)) - 4 : x), y: r(y) };
}

const toCodes = (ids, equipment) =>
  ids
    .map((id) => equipment.find((e) => e._id === id)?.code)
    .filter(Boolean)
    .join(', ');

// Add a new item of kit, or edit one that changed at the last minute. Feeds and backup are typed
// as equipment codes (DIM-3, PD-1) because that is how crews talk; we turn them into ids here.
export default function EquipmentModal({ show, item, equipment, onClose, onSaved }) {
  const editing = Boolean(item);
  const [form, setForm] = useState({
    code: item?.code || '',
    name: item?.name || '',
    type: item?.type || 'fixture',
    department: item?.department || 'lighting',
    zone: item?.zone || '',
    x: item?.position ? String(item.position.x) : '',
    y: item?.position ? String(item.position.y) : '',
    feeds: item ? toCodes(item.feeds, equipment) : '',
    poweredBy: item ? equipment.filter((e) => e.feeds.includes(item._id)).map((e) => e.code) : [''],
    newZone: '',
    backup: item?.backup ? toCodes([item.backup], equipment) : '',
  });
  const [busy, setBusy] = useState(false);
  useEscape(onClose, busy);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null); // set when the item saved but its wiring failed
  const lock = useRef(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const zones = [...new Set(equipment.map((e) => e.zone).filter(Boolean))].sort();
  const sources = equipment
    .filter((e) => SOURCE_TYPES.includes(e.type) && e._id !== item?._id)
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const setSource = (i, code) =>
    setForm((f) => ({ ...f, poweredBy: f.poweredBy.map((c, n) => (n === i ? code : c)) }));
  const [spotHint, setSpotHint] = useState(false);

  // Picking a zone also fills in a spot beside its neighbours, unless x and y are already set.
  function pickZone(e) {
    const zone = e.target.value;
    setForm((f) => {
      const next = { ...f, zone };
      if (zone && zone !== NEW_ZONE && f.x === '' && f.y === '') {
        const spot = suggestSpot(zone, equipment, item?._id);
        if (spot) {
          next.x = String(spot.x);
          next.y = String(spot.y);
          setSpotHint(true);
        }
      }
      return next;
    });
  }

  const byCode = new Map(equipment.map((e) => [e.code.toLowerCase(), e]));
  function idsFor(text) {
    const codes = (Array.isArray(text) ? text : text.split(/[,\s]+/))
      .map((c) => c.trim())
      .filter(Boolean);
    const unknown = codes.filter((c) => !byCode.has(c.toLowerCase()));
    if (unknown.length) throw new Error(`No equipment with code ${unknown.join(', ')}`);
    return codes.map((c) => byCode.get(c.toLowerCase())._id);
  }

  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const hasX = form.x.trim() !== '';
      const hasY = form.y.trim() !== '';
      if (hasX !== hasY)
        throw new Error('Give both x and y for a stage position, or leave both empty');
      const backupIds = form.backup.trim() ? idsFor(form.backup) : [];
      const poweredIds = idsFor(form.poweredBy);
      if (!editing && !poweredIds.length && form.type !== 'power' && form.type !== 'console')
        throw new Error(
          'Say what powers it (for example DIM-3 or PD-1), or it will not be wired to anything',
        );
      const body = {
        code: form.code.trim(),
        name: form.name.trim(),
        type: form.type,
        department: form.department,
        zone: (form.zone === NEW_ZONE ? form.newZone.trim() : form.zone) || null,
        position: hasX ? { x: Number(form.x), y: Number(form.y) } : null,
        feeds: idsFor(form.feeds),
        backup: backupIds[0] || null,
      };
      const result = editing
        ? await api.updateEquipment(item._id, body)
        : await api.createEquipment(show._id, body);
      setSaved(result);
      try {
        await wireItem(result._id, poweredIds, equipment);
      } catch (err) {
        setError(
          `Saved, but wiring failed: ${err.message}. Close this window and fix it with Edit.`,
        );
        lock.current = false;
        setBusy(false);
        return;
      }
      onSaved(result);
    } catch (err) {
      setError(
        err.code === 'DUPLICATE'
          ? `An item with code ${form.code.trim()} already exists in this show. Pick another code, or find it on the Rig page and use Edit.`
          : err.details && typeof err.details === 'object'
            ? firstDetail(err)
            : err.message,
      );
      lock.current = false;
      setBusy(false);
    }
  }

  const valid = form.code.trim() && form.name.trim();
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <form
        onSubmit={submit}
        className="panel enter w-full max-w-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="eq-title"
      >
        <h2 id="eq-title" className="font-display text-3xl font-extrabold tracking-wide">
          {editing ? `Edit ${item.code}` : 'Add equipment'}
        </h2>
        <p className="mt-1 text-sm text-dim">
          {editing
            ? 'Changes apply to the blast radius straight away.'
            : 'It joins the rig and the blast radius as soon as you save.'}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[130px_1fr]">
          <label className="block">
            <span className="eyebrow">Code</span>
            <input
              autoFocus
              className={field}
              value={form.code}
              onChange={set('code')}
              maxLength={40}
              placeholder="MH-17"
            />
          </label>
          <label className="block">
            <span className="eyebrow">Name</span>
            <input
              className={field}
              value={form.name}
              onChange={set('name')}
              maxLength={120}
              placeholder="Moving head 17"
            />
          </label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="eyebrow">Type</span>
            <select className={field} value={form.type} onChange={set('type')}>
              {TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow">Department</span>
            <select className={field} value={form.department} onChange={set('department')}>
              {DEPARTMENTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="mt-3">
          <legend className="eyebrow">Powered by</legend>
          {form.poweredBy.map((code, i) => (
            <div key={i} className="flex gap-2">
              <select
                className={field}
                value={code}
                onChange={(e) => setSource(i, e.target.value)}
                aria-label={`Power source ${i + 1}`}
              >
                <option value="">Choose a power source…</option>
                {sources.map((s) => (
                  <option key={s._id} value={s.code}>
                    {s.code} · {s.name} ({s.type}
                    {s.feeds.length ? `, feeds ${s.feeds.length}` : ''}
                    {s.status === 'failed' ? ', FAILED' : ''})
                  </option>
                ))}
              </select>
              {form.poweredBy.length > 1 && (
                <Btn
                  type="button"
                  onClick={() =>
                    setForm((f) => ({ ...f, poweredBy: f.poweredBy.filter((_, n) => n !== i) }))
                  }
                >
                  Remove
                </Btn>
              )}
            </div>
          ))}
          <button
            type="button"
            className="num mt-1.5 text-xs text-dim underline hover:text-paper"
            onClick={() => setForm((f) => ({ ...f, poweredBy: [...f.poweredBy, ''] }))}
          >
            + another power source
          </button>
          <p className="mt-1 text-xs text-dim">
            A PAR or moving head usually takes one dimmer pack. A dimmer pack takes a distro and a
            DMX line.
          </p>
        </fieldset>
        <label className="mt-3 block">
          <span className="eyebrow">This item powers or drives (codes, comma separated)</span>
          <input
            className={field}
            value={form.feeds}
            onChange={set('feeds')}
            placeholder="e.g. MH-17, MH-18. Leave empty for a fixture."
          />
        </label>
        <label className="mt-3 block">
          <span className="eyebrow">Backup (code, optional)</span>
          <input
            className={field}
            value={form.backup}
            onChange={set('backup')}
            placeholder="FOH-CON-B"
          />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_90px_90px]">
          <label className="col-span-2 block sm:col-span-1">
            <span className="eyebrow">Zone</span>
            <select className={field} value={form.zone} onChange={pickZone}>
              <option value="">No zone</option>
              {zones.map((z) => (
                <option key={z}>{z}</option>
              ))}
              <option value={NEW_ZONE}>New zone…</option>
            </select>
            {form.zone === NEW_ZONE && (
              <input
                className={field}
                value={form.newZone}
                onChange={set('newZone')}
                maxLength={60}
                placeholder="Name the new zone"
                autoFocus
              />
            )}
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
              placeholder="0–100"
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
              placeholder="0–100"
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-dim">
          {spotHint
            ? 'Position filled in beside the other items in this zone. Change x and y to move it.'
            : 'Plan x and y (0 to 100) place it on the Stage page. Leave them empty and it waits in "Not placed".'}
        </p>
        {error && (
          <p className="enter mt-4 border border-crit/60 bg-crit/10 p-3 text-sm" role="alert">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2 border-t border-rule pt-4">
          <Btn type="button" onClick={() => (saved ? onSaved(saved) : onClose())} disabled={busy}>
            Cancel
          </Btn>
          <Btn type="submit" variant="primary" busy={busy} busyLabel="Saving…" disabled={!valid}>
            {editing ? 'Save changes' : 'Add to rig'}
          </Btn>
        </div>
      </form>
    </div>
  );
}

function firstDetail(err) {
  const first = Object.values(err.details)[0];
  return `${err.message}${typeof first === 'string' ? `: ${first}` : ''}`;
}
