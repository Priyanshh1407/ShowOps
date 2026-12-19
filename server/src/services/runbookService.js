const Runbook = require('../models/Runbook');

async function list() {
  return Runbook.find().sort({ equipmentType: 1, failureMode: 1 }).lean();
}

async function create(body) {
  return Runbook.create(body); // duplicate type + mode -> 11000 -> 409
}

// Exact type + failure mode first, then that type's 'generic' runbook, else null.
async function match(equipmentType, failureMode) {
  return (
    (await Runbook.findOne({ equipmentType, failureMode }).lean()) ||
    (await Runbook.findOne({ equipmentType, failureMode: 'generic' }).lean())
  );
}

module.exports = { list, create, match };
