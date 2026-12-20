const Show = require('../models/Show');
const Equipment = require('../models/Equipment');
const Cue = require('../models/Cue');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const { OPEN_STATUSES } = require('../engine/incidentState');

async function getShowOr404(id) {
  const show = await Show.findById(id);
  if (!show) throw new AppError(404, 'NOT_FOUND', 'Show not found', { showId: String(id) });
  return show;
}

async function create(body) {
  return Show.create(body);
}

// Every show with its open-incident count, for the shows list.
async function list({ status }) {
  const shows = await Show.find(status ? { status } : {})
    .sort({ date: -1 })
    .lean();
  const open = await Incident.aggregate([
    { $match: { status: { $in: OPEN_STATUSES } } },
    { $group: { _id: '$showId', count: { $sum: 1 } } },
  ]);
  const openByShow = new Map(open.map((o) => [String(o._id), o.count]));
  return shows.map((s) => ({ ...s, openIncidents: openByShow.get(String(s._id)) || 0 }));
}

async function get(id) {
  const show = await getShowOr404(id);
  const [equipment, cues, openIncidents] = await Promise.all([
    Equipment.countDocuments({ showId: show._id }),
    Cue.countDocuments({ showId: show._id }),
    Incident.countDocuments({ showId: show._id, status: { $in: OPEN_STATUSES } }),
  ]);
  return { ...show.toObject(), counts: { equipment, cues, openIncidents } };
}

async function update(id, body) {
  const show = await getShowOr404(id);
  Object.assign(show, body);
  if (body.status === 'live' && !show.startedAt) show.startedAt = new Date();
  // An ended show can be restarted: going live or back to planned clears the end time.
  if (body.status === 'ended') show.endedAt = show.endedAt || new Date();
  else if (body.status) show.endedAt = undefined;
  return show.save();
}

// The pointer can sit on 0 (pre-show) or on any existing cue number.
async function moveCue(id, body) {
  const show = await getShowOr404(id);
  const numbers = (await Cue.find({ showId: show._id }).distinct('number')).sort((a, b) => a - b);
  const positions = [0, ...numbers];

  let target;
  if (body.cue !== undefined) {
    if (!positions.includes(body.cue)) {
      throw new AppError(400, 'VALIDATION_ERROR', `No cue ${body.cue} in this show`, {
        cue: `Must be 0 or an existing cue number`,
      });
    }
    target = body.cue;
  } else {
    // Position of the current cue; if it was deleted, the closest one before it.
    const index = positions.filter((n) => n <= show.currentCue).length - 1;
    const next = positions[index + body.step];
    if (next === undefined) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No cue in that direction', {
        step: body.step > 0 ? 'Already at the last cue' : 'Already at pre-show',
      });
    }
    target = next;
  }

  show.currentCue = target;
  return show.save();
}

// Refused while incidents are open; otherwise the show and everything in it goes.
async function remove(id) {
  const show = await getShowOr404(id);
  const open = await Incident.countDocuments({ showId: show._id, status: { $in: OPEN_STATUSES } });
  if (open) {
    throw new AppError(409, 'IN_USE', `Show has ${open} open incident(s)`, { openIncidents: open });
  }
  await Promise.all([
    Equipment.deleteMany({ showId: show._id }),
    Cue.deleteMany({ showId: show._id }),
    Incident.deleteMany({ showId: show._id }),
  ]);
  await show.deleteOne();
}

module.exports = { getShowOr404, create, list, get, update, moveCue, remove };
