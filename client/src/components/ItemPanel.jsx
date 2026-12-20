import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { FAILURE_MODES, defaultMode } from '../lib.js';
import { Btn, Tape } from './ui.jsx';
import { Preview } from './LogIncidentModal.jsx';

// Side panel for one selected piece of kit: where it is, what feeds it, a what-if preview, and a way to log it.
export default function ItemPanel({ show, item, equipment, incident, onLog }) {
  const [mode, setMode] = useState(defaultMode(item.type));
  const [preview, setPreview] = useState({ loading: true });
  const backup = equipment.find((e) => e._id === item.backup);
  const fedBy = equipment.filter((e) => e.feeds.includes(item._id)).map((e) => e.code);

  useEffect(() => {
    setMode(defaultMode(item.type));
  }, [item._id, item.type]);

  useEffect(() => {
    let current = true;
    setPreview({ loading: true });
    api
      .preview(show._id, { equipmentId: item._id, failureMode: mode })
      .then((data) => current && setPreview({ data }))
      .catch((error) => current && setPreview({ error }));
    return () => {
      current = false;
    };
  }, [item._id, mode, show._id]);

  return (
    <aside className="panel enter">
      <p className="eyebrow">Selected</p>
      <h2 className="num mt-1 flex items-center gap-2 text-2xl font-medium">
        <Tape department={item.department} />
        {item.code}
      </h2>
      <p className="text-sm text-dim">{item.name}</p>
      <dl className="num mt-3 grid grid-cols-2 gap-y-1 text-xs">
        <dt className="text-dim">type</dt>
        <dd>{item.type}</dd>
        <dt className="text-dim">zone</dt>
        <dd>{item.zone || 'not placed'}</dd>
        <dt className="text-dim">fed by</dt>
        <dd>{fedBy.length ? fedBy.join(', ') : 'nothing'}</dd>
        <dt className="text-dim">department</dt>
        <dd>{item.department}</dd>
        <dt className="text-dim">feeds</dt>
        <dd>{item.feeds.length} items</dd>
        <dt className="text-dim">backup</dt>
        <dd>{backup ? backup.code : 'none'}</dd>
        <dt className="text-dim">status</dt>
        <dd className={item.status === 'failed' ? 'text-crit' : 'text-ok'}>{item.status}</dd>
      </dl>

      {incident && (
        <Link
          to={`/incidents/${incident._id}`}
          className="mt-4 block border border-crit/50 bg-crit/10 p-3 text-sm hover:bg-crit/20"
        >
          Open incident ({incident.severity}, {incident.status}) →
        </Link>
      )}

      <p className="eyebrow mt-5 mb-2">What if it failed?</p>
      <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Failure mode">
        {FAILURE_MODES.map((m) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`rounded-[2px] border px-2.5 py-1 text-xs ${
              mode === m.id
                ? 'border-paper bg-paper font-semibold text-ink'
                : 'border-rule text-dim hover:border-dim'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <Preview state={preview} />
      <Btn
        className="mt-4 w-full"
        variant="primary"
        disabled={item.status === 'failed'}
        onClick={onLog}
      >
        {item.status === 'failed' ? 'Already failed' : 'Log incident…'}
      </Btn>
    </aside>
  );
}
