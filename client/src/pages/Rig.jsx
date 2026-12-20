import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Background, Controls, Handle, Position, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { ACTIVE_STATUSES, radiusOf } from '../lib.js';
import { Btn, EmptyState, ErrorPanel } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';
import LogIncidentModal from '../components/LogIncidentModal.jsx';
import { useEquipmentEditor } from '../hooks/useEquipmentEditor.jsx';
import ItemPanel from '../components/ItemPanel.jsx';

const TIERS = ['POWER', 'CONSOLE', 'DMX', 'DIMMERS · PROCESSORS', 'FIXTURES · WALLS · AMPS'];
const COL_X = [0, 230, 460, 690, 960];
const ROW = 46;
const FX_W = 78;
const FX_ROW = 30;

// Tier by type, as the spec asks: power, console, DMX, dimmers, fixtures. Audio desks sit with the
// consoles and amplifier racks with the fixtures.
function tierOf(e) {
  switch (e.type) {
    case 'power':
      return 0;
    case 'console':
      return 1;
    case 'audio':
      return e.feeds.length ? 1 : 4;
    case 'dmx':
      return 2;
    case 'dimmer':
    case 'led_processor':
      return 3;
    default:
      return 4; // fixture, led_wall
  }
}
const byCode = (a, b) => a.code.localeCompare(b.code, undefined, { numeric: true });

export function layout(equipment) {
  const tiers = [[], [], [], [], []];
  equipment.forEach((e) => tiers[tierOf(e)].push(e));
  tiers.forEach((t) => t.sort(byCode));

  const fx = tiers[4];
  const perCol = fx.length > 60 ? 24 : 16;
  // Small shows use the wide boxes, so their columns sit further apart.
  const colW = equipment.length > 60 ? FX_W : 122;
  const fxCols = Math.max(1, Math.ceil(fx.length / perCol));
  const fxHeight = Math.min(fx.length, perCol) * FX_ROW;
  const tallest = Math.max(fxHeight, ...tiers.slice(0, 4).map((t) => t.length * ROW));

  const pos = {};
  tiers.slice(0, 4).forEach((t, ti) => {
    const offset = (tallest - t.length * ROW) / 2;
    t.forEach((e, i) => (pos[e._id] = { x: COL_X[ti], y: offset + i * ROW }));
  });
  const fxOffset = (tallest - fxHeight) / 2;
  fx.forEach((e, i) => {
    pos[e._id] = {
      x: COL_X[4] + Math.floor(i / perCol) * colW,
      y: fxOffset + (i % perCol) * FX_ROW,
    };
  });
  return { pos, fxCols, tallest };
}

const STATE_CLASS = {
  failed: 'border-crit bg-crit/20 text-[#ffd2d2]',
  affected: 'border-warn bg-warn/15 text-paper',
  backup: 'border-dashed border-ok bg-ok/10 text-paper',
  ok: 'border-faint bg-panel2 text-paper',
};

function RigNode({ data }) {
  const small = data.small;
  return (
    <div
      title={`${data.code} · ${data.name}`}
      className={`num cursor-pointer border text-center ${small ? 'w-[66px] py-[2px] text-[10px]' : 'w-[110px] py-1.5 text-[11px]'} ${STATE_CLASS[data.state]} ${
        data.selected ? 'outline-2 outline-offset-2 outline-paper' : ''
      } ${data.powered ? 'ring-1 ring-paper' : ''} ${data.dim ? 'opacity-30' : ''} ${data.state === 'failed' ? 'blink' : ''}`}
    >
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} isConnectable={false} />
      {data.code}
      <Handle
        type="source"
        position={Position.Right}
        style={{ opacity: 0 }}
        isConnectable={false}
      />
    </div>
  );
}
const nodeTypes = { rig: RigNode };

export default function Rig() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(null);
  const [logging, setLogging] = useState(false);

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

  const editor = useEquipmentEditor({
    show: data?.show,
    equipment: data?.equipment || [],
    refetch,
    select: setSelectedId,
  });

  const graph = useMemo(() => {
    if (!data) return null;
    const { equipment, incidents } = data;
    const active = incidents.filter((i) => ACTIVE_STATUSES.includes(i.status));
    const affected = new Set(active.flatMap((i) => radiusOf(i)?.affectedEquipment || []));
    const backups = new Set(active.map((i) => radiusOf(i)?.backupSuggested).filter(Boolean));
    const { pos } = layout(equipment);
    const small = equipment.length > 60;
    const stateOf = (e) =>
      e.status === 'failed'
        ? 'failed'
        : affected.has(e.code)
          ? 'affected'
          : backups.has(e.code)
            ? 'backup'
            : 'ok';

    // Selecting a power source lights up everything downstream of it and dims the rest.
    const byId = new Map(equipment.map((e) => [e._id, e]));
    const selected = byId.get(selectedId);
    const downstream = new Set();
    if (selected) {
      const stack = [...selected.feeds];
      while (stack.length) {
        const id = stack.pop();
        if (downstream.has(id)) continue;
        downstream.add(id);
        byId.get(id)?.feeds.forEach((c) => stack.push(c));
      }
    }
    const focus = downstream.size > 0;

    const nodes = equipment.map((e) => ({
      id: e._id,
      type: 'rig',
      position: pos[e._id],
      draggable: false,
      data: {
        code: e.code,
        name: e.name,
        state: stateOf(e),
        small: small && tierOf(e) === 4,
        selected: e._id === selectedId,
        powered: downstream.has(e._id),
        dim: focus && e._id !== selectedId && !downstream.has(e._id),
      },
    }));

    const down = new Set(
      equipment
        .filter((e) => stateOf(e) === 'failed' || stateOf(e) === 'affected')
        .map((e) => e._id),
    );
    const many = equipment.length > 150;
    const edges = [];
    equipment.forEach((e) =>
      e.feeds.forEach((child) => {
        const hot = down.has(e._id) && down.has(child);
        const powers = focus && (e._id === selectedId || downstream.has(e._id));
        if (many && !hot && !powers) return; // 300+ faint lines are noise; show only the failure path
        edges.push({
          id: `${e._id}-${child}`,
          source: e._id,
          target: child,
          style: powers
            ? { stroke: '#ece6d8', strokeWidth: 1.8 }
            : focus
              ? { stroke: '#262b31', strokeWidth: 1, opacity: 0.5 }
              : hot
                ? { stroke: '#ffa21f', strokeWidth: 1.6 }
                : { stroke: '#3a4048', strokeWidth: 1 },
          zIndex: powers ? 2 : hot ? 1 : 0,
        });
      }),
    );
    return { nodes, edges, counts: { failed: [...down].length, affected: affected.size } };
  }, [data, selectedId]);

  if (loading) return <PageLoader label="Loading rig plot" slow={slow} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={refetch} />;

  const { show, equipment, incidents } = data;
  if (!equipment.length)
    return (
      <EmptyState
        title="No equipment in this show."
        hint="Run npm run seed to load the demo rig, or add equipment through the API."
      />
    );

  const selected = equipment.find((e) => e._id === selectedId) || null;
  const incidentFor = (item) =>
    incidents.find((i) => i.equipmentId === item._id && ACTIVE_STATUSES.includes(i.status)) || null;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{show.name}</p>
          <h1 className="font-display text-5xl leading-none font-extrabold tracking-wide">
            Rig plot
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Btn onClick={editor.openAdd}>Add equipment</Btn>
          <div className="num flex gap-5 text-xs text-dim">
            <span>
              <i className="mr-1.5 inline-block h-2.5 w-2.5 border border-crit bg-crit/30" />
              failed
            </span>
            <span>
              <i className="mr-1.5 inline-block h-2.5 w-2.5 border border-warn bg-warn/20" />
              affected
            </span>
            <span>
              <i className="mr-1.5 inline-block h-2.5 w-2.5 border border-dashed border-ok" />
              suggested backup
            </span>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-[1fr_340px]">
        <section className="panel p-0!">
          <div className="grid grid-cols-5 border-b border-rule px-3 py-2">
            {TIERS.map((t) => (
              <span key={t} className="eyebrow truncate">
                {t}
              </span>
            ))}
          </div>
          <div className="h-[66vh] min-h-[420px]">
            <ReactFlow
              nodes={graph.nodes}
              edges={graph.edges}
              nodeTypes={nodeTypes}
              className="dark"
              fitView
              fitViewOptions={{ padding: 0.08 }}
              minZoom={0.08}
              maxZoom={2}
              nodesDraggable={false}
              nodesConnectable={false}
              onNodeClick={(_, n) => setSelectedId(n.id)}
              onPaneClick={() => setSelectedId(null)}
              proOptions={{ hideAttribution: false }}
            >
              <Background color="#262b31" gap={24} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <div className="num flex flex-wrap justify-between gap-x-6 border-t border-rule px-3 py-2 text-[11px] text-dim">
            <span>RIG PLOT · {show.name.toUpperCase()}</span>
            <span>
              {equipment.length} ITEMS · {graph.counts.failed} DOWN · SYNC 5 S
            </span>
          </div>
        </section>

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
          <aside className="panel text-sm text-dim">
            <p className="eyebrow mb-2">Nothing selected</p>
            Click any item to see what it feeds, preview what its failure would take down, or log an
            incident.
            <p className="mt-3">Scroll to zoom, drag the background to pan.</p>
          </aside>
        )}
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
