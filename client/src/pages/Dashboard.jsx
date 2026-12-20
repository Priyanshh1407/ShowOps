import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { ACTIVE_STATUSES, OPEN_STATUSES, SEV_RANK, fmtClock, radiusOf } from '../lib.js';
import { EmptyState, ErrorPanel, Btn, StatusChip } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';
import CueHeader from '../components/CueHeader.jsx';
import IncidentCard from '../components/IncidentCard.jsx';
import ImpactChart from '../components/ImpactChart.jsx';
import LogIncidentModal from '../components/LogIncidentModal.jsx';

const POLL_MS = 5000;

function useNow(ms) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export default function Dashboard() {
  const { id } = useParams();
  const navigate = useNavigate();
  const now = useNow(10000);
  const [logging, setLogging] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState(null);

  const { data, error, loading, slow, syncedAt, refetch } = useApi(
    async () => {
      const [show, cues, equipment, incidents] = await Promise.all([
        api.getShow(id),
        api.listCues(id),
        api.listEquipment(id),
        api.listIncidents(id),
      ]);
      return { show, cues, equipment, incidents };
    },
    [id],
    { pollMs: POLL_MS },
  );

  const view = useMemo(() => {
    if (!data) return null;
    const { show, cues, equipment, incidents } = data;
    const current = cues.find((c) => c.number === show.currentCue) || null;
    const offset = current ? current.startOffsetSec : 0;
    const upcoming = cues.filter((c) => c.number >= Math.max(show.currentCue, 1));

    // Which fixtures the active incidents take away, to size each cue's bar.
    const idByCode = new Map(equipment.map((e) => [e.code, e._id]));
    const lost = new Set();
    incidents
      .filter((i) => ACTIVE_STATUSES.includes(i.status))
      .forEach((i) =>
        radiusOf(i)?.affectedEquipment?.forEach((code) => lost.add(idByCode.get(code))),
      );
    const shares = {};
    upcoming.forEach((c) => {
      shares[c.number] = c.fixtures.length
        ? c.fixtures.filter((f) => lost.has(f)).length / c.fixtures.length
        : 0;
    });

    const nextAffected = upcoming.find((c) => c.status !== 'safe') || null;
    const firstBlocked = upcoming.find((c) => c.status === 'blocked') || null;
    const open = incidents
      .filter((i) => OPEN_STATUSES.includes(i.status))
      .sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]);
    return {
      show,
      cues,
      equipment,
      upcoming,
      shares,
      nextAffected,
      firstBlocked,
      open,
      current,
      secondsToNext: nextAffected ? Math.max(0, nextAffected.startOffsetSec - offset) : null,
      secondsToBlocked: firstBlocked ? Math.max(0, firstBlocked.startOffsetSec - offset) : null,
    };
  }, [data]);

  const move = useCallback(
    async (body) => {
      setMoving(true);
      setMoveError(null);
      try {
        await api.moveCue(id, body);
        await refetch();
      } catch (e) {
        setMoveError(e);
      } finally {
        setMoving(false);
      }
    },
    [id, refetch],
  );

  const setStatus = useCallback(
    async (status) => {
      setMoving(true);
      setMoveError(null);
      try {
        await api.updateShow(id, { status });
        await refetch();
      } catch (e) {
        setMoveError(e);
      } finally {
        setMoving(false);
      }
    },
    [id, refetch],
  );

  // Keyboard: Space next cue, Left back, L log incident. Ignored while typing or in a dialog.
  useEffect(() => {
    const onKey = (e) => {
      if (logging || !view || e.target.closest('input, textarea, select, button')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts like Ctrl+L alone
      if (e.code === 'Space') {
        e.preventDefault();
        move({ step: 1 });
      } else if (e.key === 'ArrowLeft' && view.show.currentCue > 0) move({ step: -1 });
      else if (e.key.toLowerCase() === 'l') {
        e.preventDefault(); // otherwise the keystroke lands in the modal's filter box
        setLogging(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [logging, view, move]);

  if (loading) return <PageLoader label="Loading show" slow={slow} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={refetch} />;

  const {
    show,
    equipment,
    upcoming,
    shares,
    nextAffected,
    firstBlocked,
    open,
    current,
    secondsToNext,
    secondsToBlocked,
  } = view;

  return (
    <div className="grid items-start gap-7 lg:grid-cols-[372px_1fr]">
      <div className="grid gap-7">
        <CueHeader
          show={show}
          cue={current}
          total={view.cues.length}
          nextAffected={nextAffected}
          secondsToNext={secondsToNext}
          busy={moving}
          error={moveError}
          onBack={() => move({ step: -1 })}
          onNext={() => move({ step: 1 })}
          onLog={() => setLogging(true)}
          onStatus={setStatus}
          statusBusy={moving}
        />

        <section className="panel">
          <div className="mb-3.5 flex items-baseline justify-between">
            <h2 className="eyebrow">Open incidents</h2>
            <span className="eyebrow">{open.length} · worst first</span>
          </div>
          {open.length ? (
            open.map((i) => <IncidentCard key={i._id} incident={i} now={now} />)
          ) : (
            <EmptyState
              title="No incidents. The show is clean."
              hint="Something failed? Log it and see what it takes down."
              action={<Btn onClick={() => setLogging(true)}>Log incident…</Btn>}
            />
          )}
        </section>
      </div>

      <div className="grid gap-7">
        <section className="panel">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="eyebrow whitespace-nowrap">Impact by cue</h2>
            <span className="eyebrow flex items-center gap-2 whitespace-nowrap">
              <span className={`inline-block h-[7px] w-[7px] ${error ? 'bg-crit' : 'bg-ok'}`} />
              {error ? 'sync failed, retrying' : `synced ${fmtClock(syncedAt)}`}
            </span>
          </div>
          <ImpactChart
            cues={upcoming}
            shares={shares}
            currentCue={show.currentCue}
            nextAffected={nextAffected}
            firstBlocked={firstBlocked}
            secondsToNext={secondsToNext}
            secondsToBlocked={secondsToBlocked}
          />
          <p className="mt-2 text-xs text-dim">
            Bar height is the share of that cue&apos;s fixtures the open incidents take away.
          </p>
        </section>

        <section className="panel">
          <h2 className="eyebrow mb-3">Coming up</h2>
          {upcoming.length ? (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[11px] tracking-widest text-dim uppercase">
                  <th className="py-1.5 font-medium">Cue</th>
                  <th className="font-medium">Label</th>
                  <th className="font-medium">Starts</th>
                  <th className="text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.slice(0, 8).map((c) => (
                  <tr key={c._id} className="border-t border-rule">
                    <td className="num py-2">{c.number}</td>
                    <td>{c.label}</td>
                    <td className="num text-dim">
                      T+{Math.floor(c.startOffsetSec / 60)}:
                      {String(c.startOffsetSec % 60).padStart(2, '0')}
                    </td>
                    <td className="text-right">
                      <StatusChip status={c.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState title="No cues left." hint="The show has reached its last cue." />
          )}
        </section>
      </div>

      {logging && (
        <LogIncidentModal
          show={show}
          equipment={equipment}
          onClose={() => setLogging(false)}
          onCreated={(incident) => navigate(`/incidents/${incident._id}`)}
        />
      )}
    </div>
  );
}
