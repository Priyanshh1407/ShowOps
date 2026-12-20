const Show = require('../models/Show');
const Equipment = require('../models/Equipment');
const Incident = require('../models/Incident');
const incidentService = require('../services/incidentService');
const { computeForShow } = require('../services/blastRadiusService');
const runbookService = require('../services/runbookService');

// One open incident per show, so the blocked and degraded colours show up everywhere
// (chart, cue sheet, stage plan, rig, report). Safe to run twice: an item that is already
// failed is skipped. `npm run seed` runs it last; `npm run seed:clean` skips it.
const PLAN = [
  { show: 'Neon Nights Live', code: 'DIM-3', failureMode: 'no_output' },
  { show: 'Horizon World Tour', code: 'PD-1', failureMode: 'power_loss' },
];

// Finished incidents from earlier in the day, so the post-show report has real numbers to show:
// mean times to acknowledge / mitigate / resolve, a department split, and one repeat offender per
// show. Times are in seconds after detection; hoursAgo is how long before the seed ran.
const HISTORY = {
  'Neon Nights Live': [
    {
      code: 'DIM-1',
      mode: 'power_loss',
      cue: 3,
      hoursAgo: 6,
      ack: 25,
      mit: 250,
      res: 660,
      status: 'resolved',
      note: 'Reseated the distro feed and reset the breaker',
    },
    {
      code: 'LEDP-1',
      mode: 'signal_loss',
      cue: 5,
      hoursAgo: 5,
      ack: 40,
      mit: 360,
      res: 840,
      status: 'reviewed',
      note: 'Swapped the HDMI run to the spare processor input',
    },
    {
      code: 'MH-2',
      mode: 'freeze',
      cue: 6,
      hoursAgo: 4,
      ack: 15,
      mit: 150,
      res: 420,
      status: 'resolved',
      note: 'Power cycled the fixture and re-addressed it',
    },
    {
      code: 'DIM-1',
      mode: 'no_output',
      cue: 8,
      hoursAgo: 3,
      ack: 55,
      mit: 540,
      res: 1320,
      status: 'reviewed',
      note: 'Replaced the dimmer card and re-patched the channels',
    },
    {
      code: 'PD-2',
      mode: 'power_loss',
      cue: 9,
      hoursAgo: 2,
      ack: 30,
      mit: 300,
      res: 780,
      status: 'resolved',
      note: 'Moved the load to the second distro and re-tested',
    },
  ],
  'Horizon World Tour': [
    {
      code: 'DIM-4',
      mode: 'power_loss',
      cue: 4,
      hoursAgo: 7,
      ack: 20,
      mit: 200,
      res: 540,
      status: 'resolved',
      note: 'Replaced the blown fuse and powered the rack back up',
    },
    {
      code: 'MH-7',
      mode: 'freeze',
      cue: 7,
      hoursAgo: 6,
      ack: 35,
      mit: 190,
      res: 480,
      status: 'reviewed',
      note: 'Power cycled the head and reloaded its personality',
    },
    {
      code: 'AMP-5',
      mode: 'signal_loss',
      cue: 9,
      hoursAgo: 4,
      ack: 45,
      mit: 420,
      res: 900,
      status: 'resolved',
      note: 'Reseated the network audio cable at the stage box',
    },
    {
      code: 'DIM-4',
      mode: 'no_output',
      cue: 11,
      hoursAgo: 3,
      ack: 50,
      mit: 480,
      res: 1200,
      status: 'reviewed',
      note: 'Swapped the DMX terminator and re-patched the channels',
    },
    {
      code: 'PD-3',
      mode: 'power_loss',
      cue: 12,
      hoursAgo: 2,
      ack: 25,
      mit: 330,
      res: 720,
      status: 'resolved',
      note: 'Reset the breaker and rebalanced the phases',
    },
  ],
};

// Writes the history straight to the database with fixed timestamps (the service stamps "now", so
// it cannot back-date). Each entry is skipped if that item already has the same finished incident.
async function addDemoHistory() {
  const lines = [];
  const stamp = (t0, sec) => new Date(t0.getTime() + sec * 1000);
  for (const [name, entries] of Object.entries(HISTORY)) {
    const show = await Show.findOne({ name });
    if (!show) continue;
    let added = 0;
    for (const h of entries) {
      const item = await Equipment.findOne({ showId: show._id, code: h.code });
      if (!item) continue;
      const exists = await Incident.exists({
        showId: show._id,
        equipmentId: item._id,
        failureMode: h.mode,
        status: { $in: ['resolved', 'reviewed'] },
      });
      if (exists) continue;

      const radius = await computeForShow(show, { failedId: item._id, failureMode: h.mode });
      const runbook = await runbookService.match(item.type, h.mode);
      const t0 = new Date(Date.now() - h.hoursAgo * 3600 * 1000);
      const at = {
        detectedAt: t0,
        acknowledgedAt: stamp(t0, h.ack),
        mitigatingAt: stamp(t0, h.ack + 20),
        mitigatedAt: stamp(t0, h.mit),
        resolvedAt: stamp(t0, h.res),
      };
      if (h.status === 'reviewed') at.reviewedAt = stamp(t0, h.res + 900);
      const timeline = [
        {
          at: t0,
          kind: 'status',
          text: `detected: ${item.code} ${h.mode} at cue ${h.cue}, ${radius.severity}`,
        },
        { at: at.acknowledgedAt, kind: 'status', text: 'detected -> acknowledged' },
        { at: at.mitigatingAt, kind: 'status', text: 'acknowledged -> mitigating' },
        { at: at.mitigatedAt, kind: 'status', text: `mitigating -> mitigated: ${h.note}` },
        { at: at.resolvedAt, kind: 'status', text: 'mitigated -> resolved' },
      ];
      if (h.status === 'reviewed')
        timeline.push({ at: at.reviewedAt, kind: 'status', text: 'resolved -> reviewed' });

      await Incident.create({
        showId: show._id,
        equipmentId: item._id,
        failureMode: h.mode,
        severity: radius.severity,
        status: h.status,
        cueAtDetection: h.cue,
        timestamps: at,
        mitigationNote: h.note,
        runbookId: runbook ? runbook._id : null,
        blastRadius: {
          affectedEquipment: radius.affectedEquipment,
          blockedCues: radius.blockedCues,
          degradedCues: radius.degradedCues,
          nextAffectedCue: radius.nextAffectedCue,
          secondsUntilImpact: radius.secondsUntilImpact,
          backupSuggested: radius.backupSuggested,
          reasons: radius.reasons,
        },
        timeline,
      });
      added += 1;
    }
    lines.push(`${name}: ${added} finished incidents added to the history`);
  }
  return lines;
}

async function addDemoIncidents() {
  const made = [];
  for (const { show: name, code, failureMode } of PLAN) {
    const show = await Show.findOne({ name });
    if (!show) {
      made.push(`${name}: show not found (run npm run seed first)`);
      continue;
    }
    const item = await Equipment.findOne({ showId: show._id, code });
    if (!item || item.status === 'failed') {
      made.push(`${name}: ${code} skipped (missing or already failed)`);
      continue;
    }
    const inc = await incidentService.create(show._id, { equipmentId: item._id, failureMode });
    made.push(`${name}: ${code} ${failureMode} -> ${inc.severity}`);
  }
  return made;
}

async function main() {
  require('dotenv').config({ quiet: true });
  const { connectDB, disconnectDB } = require('../config/db');
  try {
    await connectDB(process.env.MONGODB_URI);
    (await addDemoHistory()).forEach((l) => console.log(l));
    (await addDemoIncidents()).forEach((l) => console.log(l));
  } catch (err) {
    console.error('Demo incidents failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) main();

module.exports = { addDemoIncidents, addDemoHistory };
