import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { Btn, EmptyState, ErrorPanel, StatusChip } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';
import { useEscape } from '../hooks/useEscape.js';

const fmtDate = (d) =>
  new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

function CreateShow({ onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', venue: '', date: '' });
  const [busy, setBusy] = useState(false);
  useEscape(onClose, busy);
  const [error, setError] = useState(null);
  const lock = useRef(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const valid = form.name.trim() && form.venue.trim() && form.date;

  async function submit(e) {
    e.preventDefault();
    if (lock.current || !valid) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const show = await api.createShow({
        name: form.name.trim(),
        venue: form.venue.trim(),
        date: new Date(form.date).toISOString(),
      });
      onCreated(show);
    } catch (err) {
      setError(err);
      lock.current = false;
      setBusy(false);
    }
  }

  const field =
    'mt-1.5 w-full rounded-[2px] border border-rule bg-ink px-3 py-2 text-sm placeholder:text-faint';
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <form
        onSubmit={submit}
        className="panel enter w-full max-w-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-show"
      >
        <h2 id="new-show" className="font-display text-3xl font-extrabold tracking-wide">
          New show
        </h2>
        <label className="mt-4 block">
          <span className="eyebrow">Name</span>
          <input
            autoFocus
            className={field}
            value={form.name}
            onChange={set('name')}
            maxLength={120}
            placeholder="Horizon World Tour"
          />
        </label>
        <label className="mt-3 block">
          <span className="eyebrow">Venue</span>
          <input
            className={field}
            value={form.venue}
            onChange={set('venue')}
            maxLength={200}
            placeholder="Arena, city"
          />
        </label>
        <label className="mt-3 block">
          <span className="eyebrow">Show date and time</span>
          <input type="datetime-local" className={field} value={form.date} onChange={set('date')} />
        </label>
        {error && (
          <p className="enter mt-4 border border-crit/60 bg-crit/10 p-3 text-sm" role="alert">
            {error.message}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2 border-t border-rule pt-4">
          <Btn type="button" onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn type="submit" variant="primary" busy={busy} busyLabel="Creating…" disabled={!valid}>
            Create show
          </Btn>
        </div>
      </form>
    </div>
  );
}

export default function Shows() {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  async function setStatus(id, status) {
    setBusyId(id);
    setActionError(null);
    try {
      await api.updateShow(id, { status });
      await refetch();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }
  const { data, error, loading, slow, refetch } = useApi(() => api.listShows(), [], {
    pollMs: 10000,
  });

  if (loading) return <PageLoader label="Loading shows" slow={slow} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={refetch} />;

  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <p className="eyebrow">Run of show</p>
          <h1 className="font-display text-5xl leading-none font-extrabold tracking-wide">Shows</h1>
        </div>
        <Btn variant="primary" onClick={() => setCreating(true)}>
          New show
        </Btn>
      </div>

      {actionError && (
        <p className="enter mb-5 border border-crit/60 bg-crit/10 p-3 text-sm" role="alert">
          {actionError.message}
        </p>
      )}

      {data.length ? (
        <ul className="grid gap-7 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((s) => (
            <li key={s._id} className="flex flex-col">
              <Link to={`/shows/${s._id}`} className="panel block flex-1 hover:border-dim">
                <div className="flex items-center justify-between">
                  <span className="eyebrow flex items-center gap-2">
                    <span
                      className={`inline-block h-2 w-2 ${s.status === 'live' ? 'blink bg-crit' : 'bg-faint'}`}
                    />
                    {s.status === 'live' ? 'Live' : s.status}
                  </span>
                  {s.openIncidents > 0 ? (
                    <StatusChip status={`${s.openIncidents} open`} />
                  ) : (
                    <span className="num text-xs text-ok">clean</span>
                  )}
                </div>
                <h2 className="mt-5 font-display text-4xl leading-[0.95] font-extrabold tracking-wide">
                  {s.name}
                </h2>
                <p className="mt-2 text-[15px]">{s.venue}</p>
                <p className="num mt-1 text-xs text-dim">{fmtDate(s.date)}</p>
                {s.status === 'live' && (
                  <p className="num mt-4 border-t border-rule pt-3 text-xs text-dim">
                    cue {s.currentCue}
                  </p>
                )}
              </Link>
              <div className="mt-3 flex gap-2">
                <Btn className="flex-1" onClick={() => navigate(`/shows/${s._id}`)}>
                  Open dashboard
                </Btn>
                {s.status === 'live' ? (
                  <Btn
                    busy={busyId === s._id}
                    busyLabel="Ending…"
                    onClick={() => setStatus(s._id, 'ended')}
                  >
                    End show
                  </Btn>
                ) : (
                  <Btn
                    variant="primary"
                    busy={busyId === s._id}
                    busyLabel="Starting…"
                    onClick={() => setStatus(s._id, 'live')}
                  >
                    {s.status === 'ended' ? 'Restart show' : 'Go live'}
                  </Btn>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="No shows yet."
          hint="Create one here, or run npm run seed to load the demo show."
          action={
            <Btn variant="primary" onClick={() => setCreating(true)}>
              New show
            </Btn>
          }
        />
      )}

      {creating && (
        <CreateShow
          onClose={() => setCreating(false)}
          onCreated={(show) => navigate(`/shows/${show._id}`)}
        />
      )}
    </div>
  );
}
