import { Link } from 'react-router-dom';
import { SeverityBadge, StatusChip, Tape } from './ui.jsx';
import { fmtAgo, modeLabel, radiusOf } from '../lib.js';

export default function IncidentCard({ incident, now }) {
  const { equipment: eq } = incident;
  const br = radiusOf(incident);
  const impact =
    br?.blockedCues?.length || br?.degradedCues?.length
      ? `${br.blockedCues.length} blocked, ${br.degradedCues.length} degraded cues`
      : 'No remaining cue is affected';
  return (
    <Link
      to={`/incidents/${incident._id}`}
      className="grid grid-cols-[64px_1fr] gap-3.5 border-t border-rule py-3.5 first:border-t-0 first:pt-0 hover:bg-panel2/50"
    >
      <div className={incident.severity === 'SEV1' ? 'blink' : ''}>
        <SeverityBadge severity={incident.severity} />
        <p className="num mt-1.5 text-[10px] tracking-widest text-dim uppercase">
          {fmtAgo(incident.timestamps.detectedAt, now)}
        </p>
      </div>
      <div className="min-w-0">
        <p className="num flex items-center gap-2 text-[15px] font-medium">
          <Tape department={eq?.department} />
          {eq?.code || 'unknown'}{' '}
          <span className="text-dim">{modeLabel(incident.failureMode)}</span>
        </p>
        <p className="mt-0.5 mb-2 text-[13px] text-dim">{impact}</p>
        <div className="flex items-center justify-between">
          <StatusChip status={incident.status} />
          {br?.backupSuggested && (
            <span className="num text-xs text-ok">backup {br.backupSuggested}</span>
          )}
        </div>
      </div>
    </Link>
  );
}
