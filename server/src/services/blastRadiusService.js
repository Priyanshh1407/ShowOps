const Equipment = require('../models/Equipment');
const Cue = require('../models/Cue');
const { computeBlastRadius } = require('../engine/blastRadius');
const { getShowOr404 } = require('./showService');
const { assertRefsInShow } = require('./equipmentService');

// Loads a show's equipment and cues and runs the engine for one failure.
// Takes an already-loaded show; writes nothing.
async function computeForShow(show, { failedId, failureMode }) {
  const equipment = await Equipment.find({ showId: show._id }).lean();
  const cues = await Cue.find({ showId: show._id }).lean();

  return computeBlastRadius({
    equipment,
    cues,
    failedId,
    currentCue: show.currentCue,
    failureMode,
  });
}

// What-if: runs the engine for a failure that has not happened. Writes nothing.
async function preview(showId, { equipmentId, failureMode }) {
  const show = await getShowOr404(showId);
  await assertRefsInShow([equipmentId], show._id, 'equipmentId');

  return computeForShow(show, { failedId: equipmentId, failureMode });
}

module.exports = { preview, computeForShow };
