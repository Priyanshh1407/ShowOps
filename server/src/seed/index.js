const Show = require('../models/Show');
const Equipment = require('../models/Equipment');
const Cue = require('../models/Cue');
const Incident = require('../models/Incident');
const Runbook = require('../models/Runbook');
const { SHOW, EQUIPMENT, CUES, RUNBOOKS } = require('./data');

// Wipes the database and loads the seed show. Exported so the test suite can run
// it against the in-memory DB; `npm run seed` runs it against MONGODB_URI.
async function seedDatabase() {
  await Promise.all([Show, Equipment, Cue, Incident, Runbook].map((m) => m.deleteMany({})));

  const show = await Show.create({ ...SHOW, startedAt: new Date() });

  // Pass 1: create every item without feeds. `feeds` refers to items that may not
  // exist yet, so we first need all of them to have an _id.
  const created = await Equipment.insertMany(
    EQUIPMENT.map(({ code, name, type, department }) => ({
      showId: show._id,
      code,
      name,
      type,
      department,
    })),
  );
  const idByCode = new Map(created.map((e) => [e.code, e._id]));
  const resolve = (code) => {
    const id = idByCode.get(code);
    if (!id) throw new Error(`Unknown equipment code in seed data: ${code}`);
    return id;
  };

  // Pass 2: now every code has an _id, so set feeds by resolving codes through the map.
  await Equipment.bulkWrite(
    EQUIPMENT.filter((e) => e.feeds.length).map((e) => ({
      updateOne: {
        filter: { _id: resolve(e.code) },
        update: { $set: { feeds: e.feeds.map(resolve) } },
      },
    })),
  );

  await Cue.insertMany(
    CUES.map((c) => ({
      ...c,
      showId: show._id,
      fixtures: c.fixtures.map(resolve),
      criticalFixtures: c.criticalFixtures.map(resolve),
    })),
  );

  await Runbook.insertMany(RUNBOOKS);

  return { shows: 1, equipment: created.length, cues: CUES.length, runbooks: RUNBOOKS.length };
}

async function main() {
  require('dotenv').config({ quiet: true });
  const { connectDB, disconnectDB } = require('../config/db');
  try {
    await connectDB(process.env.MONGODB_URI);
    const c = await seedDatabase();
    console.log(
      `Seeded: ${c.shows} show, ${c.equipment} equipment, ${c.cues} cues, ${c.runbooks} runbooks`,
    );
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) main();

module.exports = { seedDatabase };
