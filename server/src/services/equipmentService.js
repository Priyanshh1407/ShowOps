const Equipment = require('../models/Equipment');
const Cue = require('../models/Cue');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const { findCycle } = require('../engine/cycle');
const { OPEN_STATUSES } = require('../engine/incidentState');
const { getShowOr404 } = require('./showService');

const CUE_FIXTURE_TYPES = ['fixture', 'led_wall']; // the LED wall counts as a fixture for cues

/**
 * Every id must exist (404) and belong to this show (422 CROSS_SHOW_REF).
 * Mongo cannot enforce this, so it is checked in code on every write.
 * @returns the referenced items as plain objects
 */
async function assertRefsInShow(ids, showId, field) {
  const unique = [...new Set(ids.map(String))];
  if (!unique.length) return [];

  const docs = await Equipment.find({ _id: { $in: unique } }).lean();
  const found = new Set(docs.map((d) => String(d._id)));
  const missing = unique.filter((id) => !found.has(id));
  if (missing.length) {
    throw new AppError(404, 'NOT_FOUND', 'Equipment not found', { [field]: missing });
  }

  const foreign = docs.filter((d) => !d.showId.equals(showId));
  if (foreign.length) {
    throw new AppError(
      422,
      'CROSS_SHOW_REF',
      `${field} must reference equipment in the same show`,
      {
        [field]: foreign.map((d) => String(d._id)),
      },
    );
  }
  return docs;
}

async function getEquipmentOr404(id) {
  const item = await Equipment.findById(id);
  if (!item)
    throw new AppError(404, 'NOT_FOUND', 'Equipment not found', { equipmentId: String(id) });
  return item;
}

async function create(showId, body) {
  const show = await getShowOr404(showId);
  await assertRefsInShow(body.feeds, show._id, 'feeds');
  if (body.backup) await assertRefsInShow([body.backup], show._id, 'backup');
  // A new item cannot close a loop: nothing feeds it yet. Duplicate code -> 11000 -> 409.
  return Equipment.create({ ...body, showId: show._id });
}

async function list(showId, query) {
  const show = await getShowOr404(showId);
  return Equipment.find({ showId: show._id, ...query })
    .sort({ code: 1 })
    .lean();
}

async function update(id, body) {
  const item = await getEquipmentOr404(id);

  if (body.feeds) {
    await assertRefsInShow(body.feeds, item.showId, 'feeds');

    // Apply the edit in memory and look for a loop before saving anything.
    const graph = await Equipment.find({ showId: item.showId }).lean();
    const edited = graph.map((e) => (e._id.equals(item._id) ? { ...e, feeds: body.feeds } : e));
    const path = findCycle(edited, item._id);
    if (path) {
      throw new AppError(422, 'CYCLE_DETECTED', `Feeds would create a loop: ${path.join(' → ')}`, {
        path,
      });
    }
  }

  if (body.backup) {
    if (item._id.equals(body.backup)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Validation failed', {
        backup: ['An item cannot be its own backup'],
      });
    }
    await assertRefsInShow([body.backup], item.showId, 'backup');
  }

  if (body.type && !CUE_FIXTURE_TYPES.includes(body.type)) {
    const cue = await Cue.findOne({ fixtures: item._id }).lean();
    if (cue) {
      throw new AppError(409, 'IN_USE', `${item.code} is a fixture in cue ${cue.number}`, {
        cue: cue.number,
      });
    }
  }

  Object.assign(item, body);
  return item.save();
}

// Refused while a cue, another item's feeds or backup, or an open incident refers to it.
async function remove(id) {
  const item = await getEquipmentOr404(id);
  const [cues, parents, backupFor, openIncidents] = await Promise.all([
    Cue.find({ $or: [{ fixtures: item._id }, { criticalFixtures: item._id }] }, 'number').lean(),
    Equipment.find({ feeds: item._id }, 'code').lean(),
    Equipment.find({ backup: item._id }, 'code').lean(),
    Incident.countDocuments({ equipmentId: item._id, status: { $in: OPEN_STATUSES } }),
  ]);

  if (cues.length || parents.length || backupFor.length || openIncidents) {
    throw new AppError(409, 'IN_USE', `${item.code} is still referenced`, {
      cues: cues.map((c) => c.number).sort((a, b) => a - b),
      fedBy: parents.map((p) => p.code),
      backupFor: backupFor.map((p) => p.code),
      openIncidents,
    });
  }
  await item.deleteOne();
}

module.exports = { assertRefsInShow, CUE_FIXTURE_TYPES, create, list, update, remove };
