// The seed show as plain data: no Mongoose here, so the engine tests import the
// exact same rig and cue list that `npm run seed` loads into MongoDB.
// References (feeds, fixtures) are written as equipment codes; seed/index.js
// turns them into ObjectIds.

const { row, at, applyPlacement } = require('./placement');

// range('PAR', 12) -> ['PAR-1', ..., 'PAR-12']
const range = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix}-${i + 1}`);

const SHOW = {
  name: 'Neon Nights Live',
  venue: 'NSCI Dome, Mumbai',
  date: new Date('2026-12-21T19:30:00+05:30'),
  status: 'live',
  currentCue: 10,
};

const FRT = range('FRT', 4); // front light
const BLD = range('BLD', 4); // audience blinders
const PAR = range('PAR', 12); // stage wash
const CYC = range('CYC', 4); // cyclorama
const MH = range('MH', 4); // moving heads
const STR = range('STR', 2); // strobes
const DIMMERS = range('DIM', 4);

// 12 infrastructure items. `feeds` points downstream: what this item powers or drives.
// `backup` names a standby item (not a feed): FOH-CON-B can take over from FOH-CON.
const INFRASTRUCTURE = [
  {
    code: 'PD-1',
    name: 'Power distro 1',
    type: 'power',
    department: 'power',
    feeds: [...DIMMERS, 'LEDP-1'],
  },
  {
    code: 'PD-2',
    name: 'Power distro 2',
    type: 'power',
    department: 'power',
    feeds: ['FOH-CON', 'FOH-CON-B', ...MH, ...STR],
  },
  {
    code: 'FOH-CON',
    name: 'FOH lighting console',
    type: 'console',
    department: 'lighting',
    feeds: ['DMX-U1', 'DMX-U2'],
    backup: 'FOH-CON-B',
  },
  {
    code: 'FOH-CON-B',
    name: 'Backup lighting console',
    type: 'console',
    department: 'lighting',
    feeds: [],
  },
  {
    code: 'DMX-U1',
    name: 'DMX universe 1',
    type: 'dmx',
    department: 'lighting',
    feeds: [...MH, ...STR],
  },
  { code: 'DMX-U2', name: 'DMX universe 2', type: 'dmx', department: 'lighting', feeds: DIMMERS },
  { code: 'DIM-1', name: 'Dimmer pack 1', type: 'dimmer', department: 'lighting', feeds: FRT },
  { code: 'DIM-2', name: 'Dimmer pack 2', type: 'dimmer', department: 'lighting', feeds: BLD },
  { code: 'DIM-3', name: 'Dimmer pack 3', type: 'dimmer', department: 'lighting', feeds: PAR },
  { code: 'DIM-4', name: 'Dimmer pack 4', type: 'dimmer', department: 'lighting', feeds: CYC },
  {
    code: 'LEDP-1',
    name: 'LED processor 1',
    type: 'led_processor',
    department: 'video',
    feeds: ['LED-WALL'],
  },
  { code: 'LED-WALL', name: 'LED wall', type: 'led_wall', department: 'video', feeds: [] },
];

const fixture = (code, label) => ({
  code,
  name: `${label} ${code.split('-')[1]}`,
  type: 'fixture',
  department: 'lighting',
  feeds: [],
});

// 30 fixtures.
const FIXTURES = [
  ...FRT.map((c) => fixture(c, 'Front light')),
  ...BLD.map((c) => fixture(c, 'Audience blinder')),
  ...PAR.map((c) => fixture(c, 'PAR wash')),
  ...CYC.map((c) => fixture(c, 'Cyc light')),
  ...MH.map((c) => fixture(c, 'Moving head')),
  ...STR.map((c) => fixture(c, 'Strobe')),
];

// Where everything sits on the stage plan (see seed/placement.js for the coordinates).
const PLACEMENT = {
  ...at('PD-1', 3, 18, 'Stage right wing'),
  ...at('PD-2', 97, 18, 'Stage left wing'),
  ...at('DMX-U1', 3, 30, 'Stage right wing'),
  ...at('DMX-U2', 97, 30, 'Stage left wing'),
  ...at('FOH-CON', 46, 94, 'FOH'),
  ...at('FOH-CON-B', 54, 94, 'FOH'),
  ...row(DIMMERS, { y: 3, x0: 20, x1: 80, zone: 'Backstage' }),
  ...at('LEDP-1', 92, 3, 'Backstage'),
  ...at('LED-WALL', 50, 10, 'Upstage wall'),
  ...row(CYC, { y: 14, x0: 22, x1: 78, zone: 'Cyc ground row' }),
  ...row(MH, { y: 21, x0: 28, x1: 72, zone: 'Truss 1' }),
  ...row(STR, { y: 21, x0: 12, x1: 88, zone: 'Truss 1' }),
  ...row(PAR, { y: 31, x0: 8, x1: 92, zone: 'Truss 2' }),
  ...row(FRT, { y: 42, x0: 25, x1: 75, zone: 'Front truss' }),
  ...row(BLD, { y: 58, x0: 15, x1: 85, zone: 'Audience truss' }),
};

const EQUIPMENT = applyPlacement([...INFRASTRUCTURE, ...FIXTURES], PLACEMENT, 'demo show');

// The cue table as ranges. `critical` can apply to a single cue inside a range
// (cue 8, cue 35), so it is given per cue number.
const CUE_RANGES = [
  { from: 1, to: 5, label: 'Opening', fixtures: [...CYC, ...FRT] },
  { from: 6, to: 11, label: 'Act 1 intro', fixtures: [...FRT, ...MH], critical: { 8: MH } },
  { from: 12, to: 21, label: 'Act 1 songs', fixtures: [...PAR, ...MH] },
  {
    from: 22,
    to: 22,
    label: 'Big reveal',
    fixtures: [...PAR, ...STR, 'LED-WALL'],
    critical: { 22: PAR },
  },
  { from: 23, to: 29, label: 'Act 2', fixtures: [...PAR, ...CYC, 'LED-WALL'] },
  {
    from: 30,
    to: 39,
    label: 'Finale build',
    fixtures: [...PAR, ...MH, ...STR, ...BLD],
    critical: { 35: BLD },
  },
  { from: 40, to: 40, label: 'Bows', fixtures: FRT, critical: { 40: FRT } },
];

const CUE_SPACING_SEC = 120;

// Expands the ranges into 40 cues: { number, label, startOffsetSec, fixtures, criticalFixtures }.
const CUES = CUE_RANGES.flatMap(({ from, to, label, fixtures, critical = {} }) =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const number = from + i;
    return {
      number,
      label,
      startOffsetSec: (number - 1) * CUE_SPACING_SEC,
      fixtures: [...fixtures],
      criticalFixtures: [...(critical[number] || [])],
    };
  }),
);

const RUNBOOKS = [
  {
    equipmentType: 'dimmer',
    failureMode: 'no_output',
    title: 'Dimmer pack: no output',
    steps: [
      'Check breaker on the distro',
      'Check DMX indicator on the pack',
      'Swap to spare dimmer',
      'Re-patch channels on the console',
      'Test at 50%',
    ],
  },
  {
    equipmentType: 'dimmer',
    failureMode: 'overheat',
    title: 'Dimmer pack: overheat',
    steps: [
      'Kill power to the pack',
      'Clear the area',
      'Check fan and vents',
      'Move load to a spare pack',
      'Log for post-show inspection',
    ],
  },
  {
    equipmentType: 'console',
    failureMode: 'freeze',
    title: 'Lighting console: freeze',
    steps: [
      'Announce on comms',
      'Switch DMX to backup console',
      'Confirm the backup is on the current cue',
      'Reboot the main console offline',
    ],
  },
  {
    equipmentType: 'power',
    failureMode: 'power_loss',
    title: 'Power distro: power loss',
    steps: [
      'Check the main breaker',
      'Check the generator or mains status',
      'Move critical loads to a second distro',
      'Call the venue electrician',
    ],
  },
  {
    equipmentType: 'fixture',
    failureMode: 'no_output',
    title: 'Fixture: no output',
    steps: [
      'Check lamp or LED status',
      'Check DMX address',
      'Re-seat the data cable',
      'Mark the fixture as parked',
    ],
  },
  {
    equipmentType: 'led_processor',
    failureMode: 'signal_loss',
    title: 'LED processor: signal loss',
    steps: [
      'Check the input source',
      'Re-seat fibre or HDMI',
      'Switch to backup input',
      'Reboot the processor',
    ],
  },
  {
    equipmentType: 'dmx',
    failureMode: 'signal_loss',
    title: 'DMX universe: signal loss',
    steps: [
      'Check the terminator',
      'Check the splitter',
      'Swap the data cable',
      'Re-send the universe from the console',
    ],
  },
];

module.exports = { SHOW, EQUIPMENT, CUES, RUNBOOKS, CUE_SPACING_SEC };
