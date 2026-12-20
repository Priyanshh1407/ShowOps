import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { ACTIVE_STATUSES, radiusOf } from '../lib.js';
import { Btn, EmptyState, ErrorPanel } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';
import LogIncidentModal from '../components/LogIncidentModal.jsx';
import ItemPanel from '../components/ItemPanel.jsx';
import { useEquipmentEditor } from '../hooks/useEquipmentEditor.jsx';

// Top-down plan of the venue, audience at the bottom. Plan coordinates (0-100) map onto this canvas.
const W = 1000;
const H = 640;
const px = (x) => 14 + x * 9.72;
const py = (y) => 14 + y * 6.12;

const COLORS = {
  failed: { stroke: '#ff4b4b', fill: '#3a1618' },
  affected: { stroke: '#ffa21f', fill: '#46300c' },
  backup: { stroke: '#46c98a', fill: '#0f2a1d' },
  ok: { stroke: '#b4b9c0', fill: '#1d2227' },
};

const LIGHTS = ['MH', 'WSH', 'PAR', 'FRT', 'BLD']; // prefixes that throw a beam
const prefixOf = (item) => item.code.split('-')[0];
const isBox = (item) =>
  !['MH', 'WSH', 'PAR', 'STR', 'FRT', 'BLD', 'CYC', 'AMP'].includes(prefixOf(item)) &&
  item.type !== 'led_wall';

// The drawing symbol follows the code prefix, as on a real lighting plot.
function Symbol({ item, state, compact }) {
  const c = COLORS[state];
  const common = { stroke: c.stroke, fill: c.fill, strokeWidth: state === 'ok' ? 1.3 : 2 };
  if (item.type === 'led_wall') {
    const w = item.zone === 'Upstage wall' ? 170 : 38;
    return (
      <g {...common}>
        <rect x={-w / 2} y={-6} width={w} height={12} />
        <path d={`M${-w / 2 + 4} 0H${w / 2 - 4}`} strokeWidth="1" opacity="0.5" />
      </g>
    );
  }
  switch (prefixOf(item)) {
    case 'MH':
      return (
        <g {...common}>
          <circle r={6.5} />
          <path d="M-3.5 0H3.5M0 -3.5V3.5" fill="none" />
        </g>
      );
    case 'WSH':
      return (
        <g {...common}>
          <circle r={6.5} />
          <circle r={3} />
        </g>
      );
    case 'PAR':
      return (
        <g {...common}>
          <circle r={5.5} />
          <path d="M-5.5 0H5.5" fill="none" />
        </g>
      );
    case 'STR':
      return (
        <g {...common}>
          <rect x={-6} y={-6} width={12} height={12} />
          <path d="M-2.5 -3.5V3.5M2.5 -3.5V3.5" fill="none" />
        </g>
      );
    case 'FRT':
    case 'BLD':
      return <path d="M0 -7.5L7.5 0L0 7.5L-7.5 0Z" {...common} />;
    case 'CYC':
      return <rect x={-8} y={-4} width={16} height={8} {...common} />;
    case 'AMP':
      return (
        <g {...common}>
          <rect x={-4.5} y={-6} width={9} height={12} />
          <circle r={2.2} />
        </g>
      );
    default: {
      const w = compact ? item.code.length * 5.4 + 6 : Math.max(36, item.code.length * 6.2 + 12);
      return <rect x={-w / 2} y={-8.5} width={w} height={17} rx={2} {...common} />;
    }
  }
}

// Fixed scenery: floor, wings, seating, barricade, FOH.
function Venue({ compact }) {
  return (
    <g aria-hidden="true">
      <defs>
        <pattern id="grid" width="48.6" height="30.6" patternUnits="userSpaceOnUse" x="14" y="14">
          <path d="M48.6 0H0V30.6" fill="none" stroke="#1c2025" strokeWidth="0.7" />
        </pattern>
        <pattern id="boards" width="20" height="9" patternUnits="userSpaceOnUse">
          <rect width="20" height="9" fill="#171a1e" />
          <path d="M0 8.5H20" stroke="#1f2328" strokeWidth="1" />
          <path d="M7 0V8.5" stroke="#1b1f23" strokeWidth="1" />
        </pattern>
        <pattern id="seats" width="8" height="8" patternUnits="userSpaceOnUse">
          <rect x="1.2" y="1.2" width="5" height="4.6" rx="1" fill="#242a30" />
        </pattern>
        <pattern
          id="mask"
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0V7" stroke="#1d2126" strokeWidth="1.4" />
        </pattern>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3e9d0" stopOpacity="0.34" />
          <stop offset="1" stopColor="#f3e9d0" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="pool" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#f3e9d0" stopOpacity="0.07" />
          <stop offset="1" stopColor="#f3e9d0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="#0e1012" />
      <rect width={W} height={H} fill="url(#grid)" />

      {/* backstage */}
      <rect
        x={px(0.5)}
        y={py(0.5)}
        width={px(99.5) - px(0.5)}
        height={py(8) - py(0.5)}
        fill="none"
        stroke="#2a2f35"
        strokeDasharray="3 4"
      />
      {!compact && (
        <text x={px(1.4)} y={py(2.6)} className="tier">
          BACKSTAGE
        </text>
      )}

      {/* wings: black masking */}
      <rect
        x={px(0.5)}
        y={py(8)}
        width={px(6) - px(0.5)}
        height={py(50) - py(8)}
        fill="url(#mask)"
        stroke="#2a2f35"
      />
      <rect
        x={px(94)}
        y={py(8)}
        width={px(99.5) - px(94)}
        height={py(50) - py(8)}
        fill="url(#mask)"
        stroke="#2a2f35"
      />
      <text x={px(3.25)} y={py(10.2)} textAnchor="middle" className="tier">
        SR
      </text>
      <text x={px(96.75)} y={py(10.2)} textAnchor="middle" className="tier">
        SL
      </text>

      {/* stage deck */}
      <rect
        x={px(6)}
        y={py(8)}
        width={px(94) - px(6)}
        height={py(50) - py(8)}
        fill="url(#boards)"
        stroke="#59616b"
        strokeWidth="1.4"
      />
      <ellipse cx={px(50)} cy={py(31)} rx={px(44)} ry={py(15)} fill="url(#pool)" />
      <path d={`M${px(6)} ${py(50)}H${px(94)}`} stroke="#8d949e" strokeWidth="3" />
      <text x={px(7)} y={py(10.6)} className="tier">
        UPSTAGE
      </text>
      <text x={px(7)} y={py(48.4)} className="tier">
        DOWNSTAGE
      </text>

      {/* barricade and pit */}
      <path
        d={`M${px(10)} ${py(53.4)}H${px(90)}`}
        stroke="#6a717b"
        strokeWidth="2"
        strokeDasharray="2 3"
      />
      <text x={px(90)} y={py(52.2)} textAnchor="end" className="tier">
        BARRICADE
      </text>

      {/* audience: general admission floor, side stands and rear stands */}
      <rect
        x={px(20)}
        y={py(55)}
        width={px(80) - px(20)}
        height={py(78) - py(55)}
        fill="url(#seats)"
        stroke="#2a2f35"
      />
      <text x={px(50)} y={py(77)} textAnchor="middle" className="tier">
        GENERAL ADMISSION
      </text>
      <rect
        x={px(2)}
        y={py(55)}
        width={px(16) - px(2)}
        height={py(86) - py(55)}
        fill="url(#seats)"
        stroke="#2a2f35"
      />
      <rect
        x={px(84)}
        y={py(55)}
        width={px(98) - px(84)}
        height={py(86) - py(55)}
        fill="url(#seats)"
        stroke="#2a2f35"
      />
      <text x={px(9)} y={py(84.6)} textAnchor="middle" className="tier">
        STANDS
      </text>
      <text x={px(91)} y={py(84.6)} textAnchor="middle" className="tier">
        STANDS
      </text>

      {/* front of house */}
      <rect
        x={px(30)}
        y={py(89)}
        width={px(70) - px(30)}
        height={py(99) - py(89)}
        fill="#14171a"
        stroke="#59616b"
      />
      <text x={px(31)} y={py(91.6)} className="tier">
        FRONT OF HOUSE
      </text>
    </g>
  );
}

// Beam cone thrown downstage from a light. Lights that are down or affected throw nothing.
function Beam({ x, y, long }) {
  const len = long ? 84 : 52;
  const spread = len * 0.24;
  return (
    <polygon
      points={`${x},${y} ${x - spread},${y + len} ${x + spread},${y + len}`}
      fill="url(#beam)"
    />
  );
}

// The plan itself, given the data. Kept apart from loading so it can be rendered on its own.
export function StageView({ data, refetch = () => {} }) {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(null);
  const [zone, setZone] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [hidden, setHidden] = useState(() => new Set());
  const [logging, setLogging] = useState(false);
  const editor = useEquipmentEditor({
    show: data.show,
    equipment: data.equipment,
    refetch,
    select: setSelectedId,
  });
  const many = data.equipment.length > 80;
  const [beams, setBeams] = useState(true); // every show starts with its lights on
  const [labels, setLabels] = useState(!many); // 300 numbers are clutter, so only big shows start without them

  const view = useMemo(() => {
    const { equipment, incidents } = data;
    const active = incidents.filter((i) => ACTIVE_STATUSES.includes(i.status));
    const affected = new Set(active.flatMap((i) => radiusOf(i)?.affectedEquipment || []));
    const backups = new Set(active.map((i) => radiusOf(i)?.backupSuggested).filter(Boolean));
    const stateOf = (e) =>
      e.status === 'failed'
        ? 'failed'
        : affected.has(e.code)
          ? 'affected'
          : backups.has(e.code)
            ? 'backup'
            : 'ok';

    const placed = equipment.filter((e) => e.position);
    const unplaced = equipment.filter((e) => !e.position);
    const zones = new Map();
    placed.forEach((e) =>
      zones.set(e.zone || 'No zone', (zones.get(e.zone || 'No zone') || 0) + 1),
    );

    // Trusses and rows: a zone laid out as one horizontal run gets a rail and a name.
    const runs = [];
    for (const name of zones.keys()) {
      if (!/truss|row|lip/i.test(name)) continue;
      const items = placed.filter((e) => (e.zone || 'No zone') === name);
      const ys = items.map((e) => e.position.y);
      const xs = items.map((e) => e.position.x);
      if (
        items.length >= 3 &&
        Math.max(...ys) - Math.min(...ys) < 1 &&
        Math.max(...xs) - Math.min(...xs) > 20
      ) {
        runs.push({ name, y: ys[0], x0: Math.min(...xs), x1: Math.max(...xs) });
      }
    }

    // Everything upstream of the selected item: its cabling path back to power and the console.
    const lines = [];
    const chain = new Set();
    if (selectedId) {
      const byId = new Map(equipment.map((e) => [e._id, e]));
      const queue = [selectedId];
      chain.add(selectedId);
      while (queue.length) {
        const cur = queue.shift();
        for (const par of equipment.filter((e) => e.feeds.includes(cur))) {
          if (par.position && byId.get(cur).position) lines.push([par, byId.get(cur)]);
          if (!chain.has(par._id)) {
            chain.add(par._id);
            queue.push(par._id);
          }
        }
      }
    }
    return { placed, unplaced, zones, runs, lines, chain, stateOf };
  }, [data, selectedId]);

  const { show, equipment, incidents } = data;
  if (!equipment.length)
    return (
      <EmptyState
        title="No equipment in this show."
        hint="Run npm run seed to load the demo rig."
      />
    );

  const selected = equipment.find((e) => e._id === selectedId) || null;
  const incidentFor = (item) =>
    incidents.find((i) => i.equipmentId === item._id && ACTIVE_STATUSES.includes(i.status)) || null;
  const departments = [...new Set(equipment.map((e) => e.department))];
  const visible = (e) => !hidden.has(e.department);
  const dim = (e) =>
    (zone && (e.zone || 'No zone') !== zone) || (selectedId && !view.chain.has(e._id));
  const toggleBtn = (on, set, label) => (
    <button
      aria-pressed={on}
      onClick={() => set(!on)}
      className={`num rounded-[2px] border px-3 py-1.5 text-[13px] ${on ? 'border-paper text-paper' : 'border-rule text-faint'}`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{show.name}</p>
          <h1 className="font-display text-5xl leading-none font-extrabold tracking-wide">
            Stage plan
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn onClick={editor.openAdd}>Add equipment</Btn>
          {departments.map((d) => (
            <button
              key={d}
              aria-pressed={!hidden.has(d)}
              onClick={() => {
                const next = new Set(hidden);
                if (next.has(d)) next.delete(d);
                else next.add(d);
                setHidden(next);
              }}
              className={`num rounded-[2px] border px-3 py-1.5 text-[13px] ${
                hidden.has(d)
                  ? 'border-rule text-faint line-through'
                  : 'border-rule text-paper hover:border-dim'
              }`}
            >
              {d}
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-rule" />
          {toggleBtn(beams, setBeams, 'Beams')}
          {toggleBtn(labels, setLabels, 'Numbers')}
          <span className="mx-1 h-6 w-px bg-rule" />
          <Btn
            onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
            disabled={zoom <= 1}
            aria-label="Zoom out"
          >
            −
          </Btn>
          <span className="num w-12 text-center text-sm">{Math.round(zoom * 100)}%</span>
          <Btn
            onClick={() => setZoom((z) => Math.min(4, z + 0.5))}
            disabled={zoom >= 4}
            aria-label="Zoom in"
          >
            +
          </Btn>
        </div>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-[1fr_340px]">
        <section className="panel p-0!">
          <div
            className="overflow-auto bg-[#0e1012]"
            style={zoom > 1 ? { maxHeight: '80vh' } : undefined}
          >
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMid meet"
              style={{ width: `${zoom * 100}%`, display: 'block' }}
              className="min-w-[680px] md:min-w-0"
              role="img"
              aria-label="Top-down stage plan showing where each item of equipment is placed"
              onClick={() => setSelectedId(null)}
            >
              <style>{`.tier{fill:#7b818b;font:500 8.5px 'IBM Plex Mono',monospace;letter-spacing:.16em}.lab{fill:#c9c4b7;font:400 8px 'IBM Plex Mono',monospace}.fx .lab{opacity:0}.fx:hover .lab{opacity:1}.nums .fx .lab{opacity:.85}`}</style>
              <Venue compact={many} />

              {/* rails and names for trusses */}
              {view.runs.map((r) => (
                <g key={r.name} aria-hidden="true">
                  <path
                    d={`M${px(r.x0) - 12} ${py(r.y) - 2.5}H${px(r.x1) + 12}M${px(r.x0) - 12} ${py(r.y) + 2.5}H${px(r.x1) + 12}`}
                    stroke="#4f5660"
                    strokeWidth="1"
                  />
                  {!many && (
                    <text x={px(r.x0) - 12} y={py(r.y) - 8} className="tier">
                      {r.name.toUpperCase()}
                    </text>
                  )}
                </g>
              ))}

              {/* light beams, under the symbols; dark or affected lights throw nothing */}
              {beams && (
                <g style={{ mixBlendMode: 'screen' }} aria-hidden="true">
                  {view.placed
                    .filter(
                      (e) =>
                        visible(e) &&
                        LIGHTS.includes(prefixOf(e)) &&
                        ['ok', 'backup'].includes(view.stateOf(e)),
                    )
                    .map((e) => (
                      <g key={e._id} opacity={dim(e) ? 0.15 : 1}>
                        <Beam
                          x={px(e.position.x)}
                          y={py(e.position.y)}
                          long={prefixOf(e) === 'MH' || prefixOf(e) === 'WSH'}
                        />
                      </g>
                    ))}
                </g>
              )}

              {/* cabling path of the selected item */}
              {view.lines.map(([from, to], i) => (
                <line
                  key={i}
                  x1={px(from.position.x)}
                  y1={py(from.position.y)}
                  x2={px(to.position.x)}
                  y2={py(to.position.y)}
                  stroke="#ece6d8"
                  strokeWidth="1.1"
                  strokeDasharray="4 3"
                  opacity="0.75"
                />
              ))}

              <g className={labels ? 'nums' : ''}>
                {view.placed.filter(visible).map((e) => {
                  const state = view.stateOf(e);
                  const isSel = e._id === selectedId;
                  const box = isBox(e);
                  const unit = e.code.split('-').slice(1).join('-');
                  return (
                    <g
                      key={e._id}
                      className="fx"
                      transform={`translate(${px(e.position.x)} ${py(e.position.y)})`}
                      opacity={dim(e) ? 0.2 : 1}
                      style={{ cursor: 'pointer' }}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedId(e._id);
                      }}
                    >
                      <title>{`${e.code} · ${e.name}${e.zone ? ` · ${e.zone}` : ''}`}</title>
                      {isSel && <circle r={17} fill="none" stroke="#ece6d8" strokeWidth="1.4" />}
                      <Symbol item={e} state={state} compact={many} />
                      {box ? (
                        <text
                          className="lab"
                          textAnchor="middle"
                          y={3}
                          style={{ opacity: 1, fill: '#ece6d8', pointerEvents: 'none' }}
                        >
                          {e.code}
                        </text>
                      ) : (
                        <text
                          className="lab"
                          textAnchor="middle"
                          y={19}
                          style={{ pointerEvents: 'none', ...(isSel ? { opacity: 1 } : {}) }}
                        >
                          {isSel || !/^\d+$/.test(unit) ? e.code : unit}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
          <div className="num flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-rule px-3 py-2 text-[11px] text-dim">
            <span>{show.name.toUpperCase()} · STAGE PLAN</span>
            <span>
              {view.placed.length} PLACED
              {view.unplaced.length ? ` · ${view.unplaced.length} NOT PLACED` : ''} · AUDIENCE AT
              BOTTOM · NOT TO SCALE
            </span>
          </div>
        </section>

        <div className="grid gap-7">
          {selected ? (
            <ItemPanel
              key={selected._id}
              show={show}
              item={selected}
              equipment={equipment}
              incident={incidentFor(selected)}
              onLog={() => setLogging(true)}
              onEdit={() => editor.openEdit(selected)}
              onSwap={() => editor.openSwap(selected)}
              onRemove={() => editor.remove(selected)}
            />
          ) : (
            <aside className="panel">
              <p className="eyebrow mb-2">Zones</p>
              <p className="mb-3 text-sm text-dim">
                Click a zone to light up everything in it, or click any item to trace its cabling
                back to power.
              </p>
              <ul className="max-h-60 overflow-y-auto border-t border-rule">
                {[...view.zones.entries()].map(([name, n]) => (
                  <li key={name}>
                    <button
                      onClick={() => setZone(zone === name ? null : name)}
                      aria-pressed={zone === name}
                      className={`flex w-full items-baseline justify-between border-b border-rule px-2 py-1.5 text-left text-sm ${
                        zone === name ? 'bg-paper text-ink' : 'hover:bg-panel2'
                      }`}
                    >
                      <span>{name}</span>
                      <span className="num text-xs opacity-60">{n}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          )}

          <aside className="panel">
            <p className="eyebrow mb-3">Key</p>
            <svg viewBox="0 0 300 100" className="w-full" aria-hidden="true">
              <style>{'.k{fill:#b4b9c0;font:400 10px "IBM Plex Mono",monospace}'}</style>
              {[
                ['MH', 'moving head', 14, 0],
                ['WSH', 'LED wash', 14, 1],
                ['PAR', 'PAR can', 14, 2],
                ['STR', 'strobe', 14, 3],
                ['FRT', 'front / blinder', 160, 0],
                ['CYC', 'cyc light', 160, 1],
                ['AMP', 'amp rack', 160, 2],
                ['PD', 'rack / console', 160, 3],
              ].map(([p, label, x, row]) => (
                <g key={p} transform={`translate(${x} ${12 + row * 25})`}>
                  <g transform={p === 'PD' ? 'scale(0.5)' : undefined}>
                    <Symbol
                      item={{ code: `${p}-1`, type: p === 'PD' ? 'power' : 'fixture', zone: '' }}
                      state="ok"
                    />
                  </g>
                  <text className="k" x={16} y={3.5}>
                    {label}
                  </text>
                </g>
              ))}
            </svg>
            <div className="num mt-3 grid gap-1 text-[11px] text-dim">
              <span>
                <i className="mr-1.5 inline-block h-2.5 w-2.5 border border-crit bg-crit/30" />
                failed
              </span>
              <span>
                <i className="mr-1.5 inline-block h-2.5 w-2.5 border border-warn bg-warn/20" />
                affected by an open incident (throws no beam)
              </span>
              <span>
                <i className="mr-1.5 inline-block h-2.5 w-2.5 border border-ok bg-ok/15" />
                suggested backup
              </span>
            </div>
          </aside>

          {view.unplaced.length > 0 && (
            <aside className="panel">
              <p className="eyebrow mb-2">Not placed ({view.unplaced.length})</p>
              <p className="mb-2 text-xs text-dim">
                These items have no position yet, so they are not on the plan. Click one, then Edit,
                and give it a Plan x and y (0 to 100) to place it.
              </p>
              <ul className="num flex max-h-28 flex-wrap gap-1.5 overflow-y-auto text-xs">
                {view.unplaced.map((e) => (
                  <li key={e._id}>
                    <button
                      onClick={() => setSelectedId(e._id)}
                      className="border border-rule px-1.5 py-0.5 hover:border-dim"
                    >
                      {e.code}
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </div>

      {editor.modal}

      {logging && selected && (
        <LogIncidentModal
          show={show}
          equipment={equipment}
          initialEquipmentId={selected._id}
          onClose={() => setLogging(false)}
          onCreated={(incident) => navigate(`/incidents/${incident._id}`)}
        />
      )}
    </div>
  );
}

export default function Stage() {
  const { id } = useParams();
  const { data, error, loading, slow, refetch } = useApi(
    async () => {
      const [show, equipment, incidents] = await Promise.all([
        api.getShow(id),
        api.listEquipment(id),
        api.listIncidents(id),
      ]);
      return { show, equipment, incidents };
    },
    [id],
    { pollMs: 5000 },
  );
  if (loading) return <PageLoader label="Loading stage plan" slow={slow} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={refetch} />;
  return <StageView data={data} refetch={refetch} />;
}
