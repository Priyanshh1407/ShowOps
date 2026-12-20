// A second, arena-scale seed show, generated in code so it stays deterministic and
// the tests can rebuild exactly the same rig. Same shape as seed/data.js: plain data,
// references written as equipment codes, no Mongoose.
//
// Scale (a 12,000-seat arena tour): 346 rig items, 150 cues over 2 h 30 min.

const { row, col, at, applyPlacement } = require('./placement');

const range = (prefix, from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix}-${from + i}`);

const SHOW = {
  name: 'Horizon World Tour',
  venue: 'Jawaharlal Nehru Stadium Arena, Delhi',
  date: new Date('2027-02-06T20:00:00+05:30'),
  status: 'planned',
  currentCue: 0,
};

const CUE_SPACING_SEC = 60;

// Small seeded random number generator (mulberry32): the same seed always gives the
// same cue list, so tests and demos are repeatable.
function makeRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Where everything sits on the plan: six moving-head trusses, three wash trusses, a strobe truss,
// PAR rows upstage and on the downstage lip, line arrays either side, racks backstage and in the wings.
function buildPlacement() {
  const MH = range('MH', 1, 120);
  const WSH = range('WSH', 1, 60);
  const PAR = range('PAR', 1, 80);
  const AMP = range('AMP', 1, 24);
  const placement = {
    ...at('LEDW-1', 50, 9.6, 'Upstage wall'),
    ...at('LEDW-2', 9, 16, 'Stage right screen'),
    ...at('LEDW-3', 91, 16, 'Stage left screen'),
    ...at('LEDW-4', 50, 64, 'Delay screen'),
    ...row(range('STR', 1, 24), { y: 47, x0: 10, x1: 90, zone: 'Strobe truss' }),
    ...row(PAR.slice(0, 40), { y: 11.8, x0: 10, x1: 90, zone: 'Upstage floor row' }),
    ...row(PAR.slice(40), { y: 50.6, x0: 4, x1: 96, zone: 'Downstage lip' }),
    ...at('PD-1', 3.2, 12, 'Stage right wing'),
    ...at('PD-2', 3.2, 18, 'Stage right wing'),
    ...at('PD-3', 96.8, 12, 'Stage left wing'),
    ...at('PD-4', 96.8, 18, 'Stage left wing'),
    ...at('PD-5', 6, 6.4, 'Backstage'),
    ...at('PD-6', 94, 6.4, 'Backstage'),
    ...at('PD-7', 3.2, 46, 'Sound wing'),
    ...at('FOH-CON', 44, 94, 'FOH'),
    ...at('FOH-CON-B', 52, 94, 'FOH'),
    ...at('VID-SRV', 60, 94, 'FOH'),
    ...at('AUD-FOH', 36, 94, 'FOH'),
    ...at('AUD-MON', 95.4, 46, 'Monitor world'),
    ...row(range('DIM', 1, 10), { y: 2.2, x0: 8, x1: 92, zone: 'Backstage' }),
    ...row(range('LEDP', 1, 4), { y: 6.4, x0: 24, x1: 76, zone: 'Backstage' }),
    ...col(range('DMX', 1, 4), { x: 3.2, y0: 24, y1: 38, zone: 'Stage right wing' }),
    ...col(range('DMX', 5, 8), { x: 96.8, y0: 24, y1: 38, zone: 'Stage left wing' }),
    ...col(AMP.slice(0, 12), { x: 0.9, y0: 9, y1: 49, zone: 'Stage right array' }),
    ...col(AMP.slice(12), { x: 99.1, y0: 9, y1: 49, zone: 'Stage left array' }),
  };
  // Moving heads and washes: one truss per 20 fixtures, spread across the stage.
  [14.5, 20.5, 26.5, 32.5, 38.5, 44].forEach((y, i) =>
    Object.assign(
      placement,
      row(MH.slice(i * 20, i * 20 + 20), { y, x0: 10, x1: 90, zone: `Truss ${i + 1}` }),
    ),
  );
  [17.5, 29.5, 41].forEach((y, i) =>
    Object.assign(
      placement,
      row(WSH.slice(i * 20, i * 20 + 20), { y, x0: 12.1, x1: 88.1, zone: `Wash truss ${i + 1}` }),
    ),
  );
  return placement;
}

function buildEquipment() {
  const item = (code, name, type, department, feeds = [], extra = {}) => ({
    code,
    name,
    type,
    department,
    feeds,
    ...extra,
  });
  const many = (prefix, from, to, name, type, department) =>
    range(prefix, from, to).map((code) =>
      item(code, `${name} ${code.split('-')[1]}`, type, department),
    );

  const MH = range('MH', 1, 120);
  const WSH = range('WSH', 1, 60);
  const STR = range('STR', 1, 24);
  const PAR = range('PAR', 1, 80);
  const AMP = range('AMP', 1, 24);

  const infrastructure = [
    // Power: six lighting/video distros and one for sound.
    item('PD-1', 'Power distro 1', 'power', 'power', [...range('DIM', 1, 5), 'LEDP-1', 'LEDP-2']),
    item('PD-2', 'Power distro 2', 'power', 'power', [...range('DIM', 6, 10), 'LEDP-3', 'LEDP-4']),
    item('PD-3', 'Power distro 3', 'power', 'power', [
      'FOH-CON',
      'FOH-CON-B',
      'VID-SRV',
      ...MH.slice(0, 40),
    ]),
    item('PD-4', 'Power distro 4', 'power', 'power', MH.slice(40, 80)),
    item('PD-5', 'Power distro 5', 'power', 'power', [...MH.slice(80, 120), ...WSH.slice(0, 30)]),
    item('PD-6', 'Power distro 6', 'power', 'power', [...WSH.slice(30, 60), ...STR]),
    item('PD-7', 'Power distro 7 (sound)', 'power', 'power', ['AUD-FOH', 'AUD-MON', ...AMP]),

    // Consoles. FOH-CON-B is the standby; it feeds nothing until it takes over.
    item('FOH-CON', 'FOH lighting console', 'console', 'lighting', range('DMX', 1, 8), {
      backup: 'FOH-CON-B',
    }),
    item('FOH-CON-B', 'Backup lighting console', 'console', 'lighting'),
    item('VID-SRV', 'Video media server', 'console', 'video', range('LEDP', 1, 4)),

    // Art-Net / DMX nodes: 1-2 drive the dimmers, 3-5 the moving heads, 6-7 the washes, 8 the strobes.
    item('DMX-1', 'DMX node 1', 'dmx', 'lighting', range('DIM', 1, 5)),
    item('DMX-2', 'DMX node 2', 'dmx', 'lighting', range('DIM', 6, 10)),
    item('DMX-3', 'DMX node 3', 'dmx', 'lighting', MH.slice(0, 40)),
    item('DMX-4', 'DMX node 4', 'dmx', 'lighting', MH.slice(40, 80)),
    item('DMX-5', 'DMX node 5', 'dmx', 'lighting', MH.slice(80, 120)),
    item('DMX-6', 'DMX node 6', 'dmx', 'lighting', WSH.slice(0, 30)),
    item('DMX-7', 'DMX node 7', 'dmx', 'lighting', WSH.slice(30, 60)),
    item('DMX-8', 'DMX node 8', 'dmx', 'lighting', STR),

    // Ten dimmer racks, eight PAR cans each.
    ...range('DIM', 1, 10).map((code, i) =>
      item(code, `Dimmer rack ${i + 1}`, 'dimmer', 'lighting', PAR.slice(i * 8, i * 8 + 8)),
    ),

    // Video: four processors, one per LED wall.
    ...range('LEDP', 1, 4).map((code, i) =>
      item(code, `LED processor ${i + 1}`, 'led_processor', 'video', [`LEDW-${i + 1}`]),
    ),

    // Sound: FOH and monitor desks, 24 amplifier racks.
    item('AUD-FOH', 'FOH audio desk', 'audio', 'sound', AMP),
    item('AUD-MON', 'Monitor audio desk', 'audio', 'sound'),
    ...many('AMP', 1, 24, 'Amp rack', 'audio', 'sound'),
  ];

  const fixtures = [
    ...many('MH', 1, 120, 'Moving head', 'fixture', 'lighting'),
    ...many('WSH', 1, 60, 'LED wash', 'fixture', 'lighting'),
    ...many('STR', 1, 24, 'Strobe', 'fixture', 'lighting'),
    ...many('PAR', 1, 80, 'PAR can', 'fixture', 'lighting'),
    ...range('LEDW', 1, 4).map((code, i) => item(code, `LED wall ${i + 1}`, 'led_wall', 'video')),
  ];

  return applyPlacement([...infrastructure, ...fixtures], buildPlacement(), 'arena show');
}

function buildCues() {
  const random = makeRandom(20270206);
  const MH = range('MH', 1, 120);
  const WSH = range('WSH', 1, 60);
  const STR = range('STR', 1, 24);
  const PAR = range('PAR', 1, 80);
  const LEDW = range('LEDW', 1, 4);

  // A contiguous run of `size` items starting somewhere random, like a bank on a truss.
  const slice = (list, size) => {
    const start = Math.floor(random() * (list.length - size + 1));
    return list.slice(start, start + size);
  };
  const between = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  const chance = (p) => random() < p;

  // Show structure: intro, twelve songs of ten cues, finale, encore.
  const sections = [{ from: 1, to: 10, label: 'Intro' }];
  for (let s = 0; s < 12; s += 1) {
    sections.push({ from: 11 + s * 10, to: 20 + s * 10, label: `Song ${s + 1}` });
  }
  sections.push({ from: 131, to: 144, label: 'Finale' }, { from: 145, to: 150, label: 'Encore' });

  const cues = [];
  for (const { from, to, label } of sections) {
    for (let number = from; number <= to; number += 1) {
      const lastOfSection = number === to;
      const fixtures = new Set([
        ...slice(MH, between(10, 60)),
        ...slice(WSH, between(8, 30)),
        ...slice(PAR, between(8, 40)),
      ]);
      if (chance(0.5)) LEDW.slice(0, between(1, 4)).forEach((w) => fixtures.add(w));
      if (lastOfSection || chance(0.15)) slice(STR, between(6, 24)).forEach((s) => fixtures.add(s));

      // Critical fixtures: the cue cannot run without them. The big moments (last cue of
      // each section) always have some; other cues occasionally do.
      const pool = [...fixtures];
      const critical = new Set();
      if (lastOfSection || chance(0.3)) {
        for (let i = 0; i < between(1, 3); i += 1)
          critical.add(pool[Math.floor(random() * pool.length)]);
      }

      cues.push({
        number,
        label,
        startOffsetSec: (number - 1) * CUE_SPACING_SEC,
        fixtures: pool,
        criticalFixtures: [...critical],
      });
    }
  }
  return cues;
}

function buildArenaShow() {
  return { SHOW, EQUIPMENT: buildEquipment(), CUES: buildCues() };
}

module.exports = { buildArenaShow };
