const Cue = require('../models/Cue');
const Equipment = require('../models/Equipment');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const { computeBlastRadius } = require('../engine/blastRadius');
const { getShowOr404 } = require('./showService');
const { assertRefsInShow, CUE_FIXTURE_TYPES } = require('./equipmentService');

// Incidents that still affect cues: open and not yet worked around.
const ACTIVE_STATUSES = ['detected', 'acknowledged', 'mitigating'];

async function checkFixtures(showId, fixtures, criticalFixtures) {
  const docs = await assertRefsInShow([...fixtures, ...criticalFixtures], showId, 'fixtures');

  const notFixtures = docs.filter((d) => !CUE_FIXTURE_TYPES.includes(d.type));
  if (notFixtures.length) {
    throw new AppError(422, 'NOT_A_FIXTURE', 'A cue can only list fixtures', {
      fixtures: notFixtures.map((d) => d.code),
    });
  }

  const inFixtures = new Set(fixtures.map(String));
  const extra = criticalFixtures.map(String).filter((id) => !inFixtures.has(id));
  if (extra.length) {
    throw new AppError(422, 'NOT_SUBSET', 'Critical fixtures must also be in fixtures', {
      criticalFixtures: extra,
    });
  }
}

async function getCueOr404(id) {
  const cue = await Cue.findById(id);
  if (!cue) throw new AppError(404, 'NOT_FOUND', 'Cue not found', { cueId: String(id) });
  return cue;
}

async function create(showId, body) {
  const show = await getShowOr404(showId);
  await checkFixtures(show._id, body.fixtures, body.criticalFixtures);
  return Cue.create({ ...body, showId: show._id }); // duplicate number -> 11000 -> 409
}

// Live status per cue: re-run the engine for each active incident over every cue
// (currentCue 0) and keep the worst status. Two failures are not combined.
async function list(showId, { from, to }) {
  const show = await getShowOr404(showId);
  const filter = { showId: show._id };
  if (from !== undefined || to !== undefined) {
    filter.number = {};
    if (from !== undefined) filter.number.$gte = from;
    if (to !== undefined) filter.number.$lte = to;
  }
  const cues = await Cue.find(filter).sort({ number: 1 }).lean();

  const status = new Map();
  const active = await Incident.find({ showId: show._id, status: { $in: ACTIVE_STATUSES } }).lean();
  if (active.length) {
    const equipment = await Equipment.find({ showId: show._id }).lean();
    for (const incident of active) {
      const r = computeBlastRadius({
        equipment,
        cues,
        failedId: incident.equipmentId,
        currentCue: 0,
        failureMode: incident.failureMode,
      });
      r.degradedCues.forEach((n) => status.get(n) !== 'blocked' && status.set(n, 'degraded'));
      r.blockedCues.forEach((n) => status.set(n, 'blocked'));
    }
  }

  return cues.map((c) => ({ ...c, status: status.get(c.number) || 'safe' }));
}

async function update(id, body) {
  const cue = await getCueOr404(id);
  if (body.fixtures || body.criticalFixtures) {
    await checkFixtures(
      cue.showId,
      body.fixtures ?? cue.fixtures,
      body.criticalFixtures ?? cue.criticalFixtures,
    );
  }
  Object.assign(cue, body);
  return cue.save();
}

async function remove(id) {
  const cue = await getCueOr404(id);
  const show = await getShowOr404(cue.showId);
  if (show.currentCue === cue.number) {
    throw new AppError(409, 'IN_USE', `Cue ${cue.number} is the current cue`, { cue: cue.number });
  }
  await cue.deleteOne();
}

module.exports = { create, list, update, remove };
