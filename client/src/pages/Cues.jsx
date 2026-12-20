import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { Btn, EmptyState, ErrorPanel, StatusChip } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';
import CueFormModal from '../components/CueFormModal.jsx';
import SwapFixtureModal from '../components/SwapFixtureModal.jsx';

const FILTERS = ['all', 'blocked', 'degraded', 'safe'];
const mmss = (sec) =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

export default function Cues() {
  const { id } = useParams();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | a cue
  const [swapping, setSwapping] = useState(false);

  const { data, error, loading, slow, refetch } = useApi(
    async () => {
      const [show, cues, equipment] = await Promise.all([
        api.getShow(id),
        api.listCues(id),
        api.listEquipment(id),
      ]);
      return { show, cues, equipment };
    },
    [id],
    { pollMs: 5000 },
  );

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.cues.filter(
      (c) =>
        (filter === 'all' || c.status === filter) &&
        (!q || c.label.toLowerCase().includes(q) || String(c.number) === q),
    );
  }, [data, filter, search]);

  if (loading) return <PageLoader label="Loading cue sheet" slow={slow} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={refetch} />;

  const { show, cues, equipment } = data;
  const count = (s) => cues.filter((c) => c.status === s).length;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{show.name}</p>
          <h1 className="font-display text-5xl leading-none font-extrabold tracking-wide">
            Cue sheet
          </h1>
        </div>
        <div className="flex gap-2">
          <Btn onClick={() => setSwapping(true)}>Swap fixture…</Btn>
          <Btn variant="primary" onClick={() => setEditing('new')}>
            Add cue
          </Btn>
        </div>
      </div>

      {cues.length === 0 ? (
        <EmptyState
          title="No cues yet."
          hint="A cue says which fixtures are in use and when it starts. Add the first one."
          action={
            <Btn variant="primary" onClick={() => setEditing('new')}>
              Add cue
            </Btn>
          }
        />
      ) : (
        <section className="panel">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="flex gap-1.5" role="radiogroup" aria-label="Filter by status">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  role="radio"
                  aria-checked={filter === f}
                  onClick={() => setFilter(f)}
                  className={`num rounded-[2px] border px-3 py-1.5 text-[13px] ${
                    filter === f
                      ? 'border-paper bg-paper font-semibold text-ink'
                      : 'border-rule text-dim hover:border-dim'
                  }`}
                >
                  {f}
                  {f !== 'all' && <span className="ml-1.5 opacity-60">{count(f)}</span>}
                </button>
              ))}
            </div>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search label or number"
              aria-label="Search cues"
              className="ml-auto w-56 rounded-[2px] border border-rule bg-ink px-3 py-1.5 text-sm placeholder:text-faint"
            />
          </div>

          <div className="max-h-[68vh] overflow-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="sticky top-0 bg-panel">
                <tr className="text-[11px] tracking-widest text-dim uppercase">
                  <th className="py-2 font-medium">Cue</th>
                  <th className="font-medium">Label</th>
                  <th className="font-medium">Starts</th>
                  <th className="text-right font-medium">Fixtures</th>
                  <th className="text-right font-medium">Critical</th>
                  <th className="text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr
                    key={c._id}
                    onClick={() => setEditing(c)}
                    className={`cursor-pointer border-t border-rule hover:bg-panel2 ${
                      c.number === show.currentCue
                        ? 'bg-panel2 shadow-[inset_3px_0_0_var(--color-paper)]'
                        : ''
                    }`}
                  >
                    <td className="num py-2 pl-2">{c.number}</td>
                    <td>{c.label}</td>
                    <td className="num text-dim">T+{mmss(c.startOffsetSec)}</td>
                    <td className="num text-right">{c.fixtures.length}</td>
                    <td className="num text-right text-dim">{c.criticalFixtures.length || '—'}</td>
                    <td className="py-2 pr-2 text-right">
                      <StatusChip status={c.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && (
              <p className="p-6 text-center text-sm text-dim">
                No cue is {filter === 'all' ? 'listed' : filter} for “{search}”.
              </p>
            )}
          </div>
          <p className="mt-3 text-xs text-dim">
            Status comes from the open incidents and updates every 5 s. Click a row to edit it.
          </p>
        </section>
      )}

      {swapping && (
        <SwapFixtureModal
          show={show}
          equipment={equipment}
          fixture={null}
          onClose={() => setSwapping(false)}
          onDone={() => {
            setSwapping(false);
            refetch();
          }}
        />
      )}

      {editing && (
        <CueFormModal
          show={show}
          cues={cues}
          equipment={equipment}
          cue={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
