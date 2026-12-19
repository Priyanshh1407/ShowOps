const { seedDatabase } = require('../src/seed');
const Show = require('../src/models/Show');
const Equipment = require('../src/models/Equipment');
const Cue = require('../src/models/Cue');

// Loads the seed show into the in-memory DB and returns handy lookups:
// ids['DIM-3'] -> equipment id, cueIds[22] -> cue id (both as strings).
async function seedRig() {
  await seedDatabase();
  const show = await Show.findOne().lean();
  const equipment = await Equipment.find({ showId: show._id }).lean();
  const cues = await Cue.find({ showId: show._id }).lean();
  return {
    show,
    showId: String(show._id),
    ids: Object.fromEntries(equipment.map((e) => [e.code, String(e._id)])),
    cueIds: Object.fromEntries(cues.map((c) => [c.number, String(c._id)])),
  };
}

// A second, empty show, for cross-show reference tests.
async function otherShow() {
  return Show.create({ name: 'Other show', venue: 'Elsewhere', date: new Date('2027-01-10') });
}

const UNUSED_ID = '0123456789abcdef01234567';

module.exports = { seedRig, otherShow, UNUSED_ID };
