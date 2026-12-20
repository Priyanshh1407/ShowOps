const mongoose = require('mongoose');
const Incident = require('../models/Incident');
const { buildReport } = require('../engine/report');
const { getShowOr404 } = require('./showService');

// One aggregation fetches each incident together with its equipment's code, name and
// department; buildReport (pure) does the maths.
async function getReport(showId) {
  const show = await getShowOr404(showId);

  const incidents = await Incident.aggregate([
    { $match: { showId: new mongoose.Types.ObjectId(showId) } },
    { $lookup: { from: 'equipment', localField: 'equipmentId', foreignField: '_id', as: 'eq' } },
    { $unwind: '$eq' },
    {
      $project: {
        status: 1,
        severity: 1,
        failureMode: 1,
        timestamps: 1,
        cueAtDetection: 1,
        equipmentCode: '$eq.code',
        equipmentName: '$eq.name',
        department: '$eq.department',
      },
    },
  ]);

  return { show: { _id: show._id, name: show.name, date: show.date }, ...buildReport(incidents) };
}

module.exports = { getReport };
