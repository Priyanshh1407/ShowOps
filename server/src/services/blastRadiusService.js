const Equipment = require('../models/Equipment');
const Cue = require('../models/Cue');
const { computeBlastRadius } = require('../engine/blastRadius');
const { getShowOr404 } = require('./showService');
const { assertRefsInShow } = require('./equipmentService');

// What-if: runs the engine for a failure that has not happened. Writes nothing.
async function preview(showId, { equipmentId, failureMode }) {
  const show = await getShowOr404(showId);
  await assertRefsInShow([equipmentId], show._id, 'equipmentId');

  const equipment = await Equipment.find({ showId: show._id }).lean();
  const cues = await Cue.find({ showId: show._id }).lean();

  return computeBlastRadius({
    equipment,
    cues,
    failedId: equipmentId,
    currentCue: show.currentCue,
    failureMode,
  });
}

module.exports = { preview };
