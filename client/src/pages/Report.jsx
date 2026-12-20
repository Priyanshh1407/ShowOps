import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { fmtDuration, modeLabel } from '../lib.js';
import { EmptyState, ErrorPanel, SeverityBadge, StatusChip, Tape } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';

// A metric that has no data yet shows a dash, never 0 or NaN.
const dur = (sec) => (sec == null ? '—' : fmtDuration(sec));
const when = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

// How long an incident lasted (detected to resolved), or how long it has been open so far.
function lasted(i) {
  const start = new Date(i.detectedAt).getTime();
  const end = i.resolvedAt ? new Date(i.resolvedAt).getTime() : Date.now();
  return { text: fmtDuration(Math.max(0, Math.round((end - start) / 1000))), open: !i.resolvedAt };
}

function Stat({ label, sub, value, empty }) {
  return (
    <div className="panel">
      <p className="eyebrow">{label}</p>
      <p className="font-display mt-2 text-6xl leading-none font-extrabold tracking-wide">
        {value}
      </p>
      <p className="mt-2 text-[13px] text-dim">{value === '—' ? empty : sub}</p>
    </div>
  );
}

export function ReportView({ report }) {
  const { overall, byDepartment, bySeverity, repeatOffenders, openIncidents, incidents } = report;
  const maxSev = Math.max(1, ...Object.values(bySeverity));

  return (
    <div>
      <div className="mb-6">
        <p className="eyebrow">{report.show.name}</p>
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-wide">
          Post-show report
        </h1>
        <p className="mt-2 text-sm text-dim">
          {report.totalIncidents} incident{report.totalIncidents === 1 ? '' : 's'} logged ·{' '}
          {overall.count - overall.openCount} finished
          {openIncidents.length > 0 &&
            ` · ${openIncidents.length} still open, counted only where they have reached a stage`}
        </p>
      </div>

      {report.totalIncidents === 0 ? (
        <EmptyState
          title="No incidents on this show yet."
          hint="Log and resolve an incident from the dashboard and the numbers appear here."
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-3">
            <Stat
              label="MTTA"
              value={dur(overall.mttaSec)}
              sub="Detected to acknowledged, mean"
              empty="Nobody has acknowledged an incident yet"
            />
            <Stat
              label="MTTM"
              value={dur(overall.mttmSec)}
              sub="Detected to mitigated, mean"
              empty="No incident has been worked around yet"
            />
            <Stat
              label="MTTR"
              value={dur(overall.mttrSec)}
              sub="Detected to resolved, mean"
              empty="No incident has been resolved yet"
            />
          </div>

          <div className="mt-7 grid items-start gap-7 lg:grid-cols-[2fr_1fr]">
            <section className="panel">
              <p className="eyebrow mb-3">By department</p>
              <table className="num w-full text-left text-sm">
                <thead className="text-[11px] tracking-widest text-dim uppercase">
                  <tr>
                    <th className="pb-2 font-normal">Dept</th>
                    <th className="pb-2 text-right font-normal">Done</th>
                    <th className="pb-2 text-right font-normal">Open</th>
                    <th className="pb-2 text-right font-normal">MTTA</th>
                    <th className="pb-2 text-right font-normal">MTTM</th>
                    <th className="pb-2 text-right font-normal">MTTR</th>
                  </tr>
                </thead>
                <tbody>
                  {byDepartment.map((d) => (
                    <tr key={d.department} className="border-t border-rule">
                      <td className="py-2">
                        <Tape department={d.department} /> {d.department}
                      </td>
                      <td className="text-right">{d.count - d.openCount}</td>
                      <td className="text-right">{d.openCount}</td>
                      <td className="text-right">{dur(d.mttaSec)}</td>
                      <td className="text-right">{dur(d.mttmSec)}</td>
                      <td className="text-right">{dur(d.mttrSec)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="panel">
              <p className="eyebrow mb-3">By severity</p>
              <ul className="grid gap-2.5">
                {Object.entries(bySeverity).map(([sev, n]) => (
                  <li key={sev} className="grid grid-cols-[64px_1fr_24px] items-center gap-3">
                    <SeverityBadge severity={sev} />
                    <span className="h-3 bg-panel2">
                      <span
                        className="block h-full bg-paper"
                        style={{ width: `${(n / maxSev) * 100}%` }}
                      />
                    </span>
                    <span className="num text-right text-sm">{n}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="mt-7 grid items-start gap-7 lg:grid-cols-[2fr_1fr]">
            <section className="panel">
              <p className="eyebrow mb-3">All incidents</p>
              <div className="overflow-x-auto">
                <table className="num w-full min-w-[640px] text-left text-sm">
                  <thead className="text-[11px] tracking-widest text-dim uppercase">
                    <tr>
                      <th className="pb-2 font-normal">Equipment</th>
                      <th className="pb-2 font-normal">Sev</th>
                      <th className="pb-2 font-normal">Mode</th>
                      <th className="pb-2 font-normal">Cue</th>
                      <th className="pb-2 font-normal">Detected</th>
                      <th className="pb-2 font-normal">Lasted</th>
                      <th className="pb-2 font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {incidents.map((i) => (
                      <tr key={i._id} className="border-t border-rule hover:bg-panel2/50">
                        <td className="py-2">
                          <Link
                            to={`/incidents/${i._id}`}
                            className="underline-offset-2 hover:underline"
                          >
                            <Tape department={i.department} /> {i.equipmentCode}
                          </Link>
                        </td>
                        <td>
                          <SeverityBadge severity={i.severity} size="sm" />
                        </td>
                        <td className="text-dim">{modeLabel(i.failureMode)}</td>
                        <td>{i.cueAtDetection ?? '—'}</td>
                        <td className="text-dim">{when(i.detectedAt)}</td>
                        <td className="text-dim">
                          {lasted(i).text}
                          {lasted(i).open && ' so far'}
                        </td>
                        <td>
                          <StatusChip status={i.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="grid gap-7">
              <section className="panel">
                <p className="eyebrow mb-3">Repeat offenders</p>
                {repeatOffenders.length === 0 ? (
                  <p className="text-sm text-dim">Nothing failed more than once.</p>
                ) : (
                  <ul className="num text-sm">
                    {repeatOffenders.map((r) => (
                      <li
                        key={r.code}
                        className="flex justify-between border-t border-rule py-2 first:border-t-0"
                      >
                        <span>
                          <Tape department={r.department} /> {r.code}{' '}
                          <span className="text-dim">{r.name}</span>
                        </span>
                        <span>{r.count}×</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {openIncidents.length > 0 && (
                <section className="panel">
                  <p className="eyebrow mb-3">Still open ({openIncidents.length})</p>
                  <ul className="num text-sm">
                    {openIncidents.map((i) => (
                      <li key={i._id} className="border-t border-rule py-2 first:border-t-0">
                        <Link to={`/incidents/${i._id}`} className="hover:underline">
                          {i.equipmentCode}
                        </Link>{' '}
                        <StatusChip status={i.status} />
                        <span className="ml-2 text-dim">open {lasted(i).text}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function Report() {
  const { id } = useParams();
  const { data, error, loading, slow, refetch } = useApi(() => api.getReport(id), [id], {
    pollMs: 10000,
  });
  if (loading) return <PageLoader label="Building report" slow={slow} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={refetch} />;
  return <ReportView report={data} />;
}
