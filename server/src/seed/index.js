const Show = require('../models/Show');
const Equipment = require('../models/Equipment');
const Cue = require('../models/Cue');
const Incident = require('../models/Incident');
const Runbook = require('../models/Runbook');
const { SHOW, EQUIPMENT, CUES, RUNBOOKS } = require('./data');
const { buildArenaShow } = require('./arena');
const { addDemoIncidents, addDemoHistory } = require('./demoIncidents');

// Loads one show (plain data from seed/data.js or seed/arena.js) into the database.
async function loadShow({ SHOW: showData, EQUIPMENT: items, CUES: cues }) {
  const show = await Show.create({ ...showData, startedAt: new Date() });

  // Pass 1: create every item without feeds. `feeds` refers to items that may not
  // exist yet, so we first need all of them to have an _id.
  const created = await Equipment.insertMany(
    items.map(({ code, name, type, department, position, zone }) => ({
      showId: show._id,
      code,
      name,
      type,
      department,
      position: position || null,
      zone: zone || null,
    })),
  );
  const idByCode = new Map(created.map((e) => [e.code, e._id]));
  const resolve = (code) => {
    const id = idByCode.get(code);
    if (!id) throw new Error(`Unknown equipment code in seed data: ${code}`);
    return id;
  };

  // Pass 2: now every code has an _id, so set feeds and backup by resolving codes through the map.
  await Equipment.bulkWrite(
    items
      .filter((e) => e.feeds.length || e.backup)
      .map((e) => ({
        updateOne: {
          filter: { _id: resolve(e.code) },
          update: {
            $set: { feeds: e.feeds.map(resolve), backup: e.backup ? resolve(e.backup) : null },
          },
        },
      })),
  );

  await Cue.insertMany(
    cues.map((c) => ({
      ...c,
      showId: show._id,
      fixtures: c.fixtures.map(resolve),
      criticalFixtures: c.criticalFixtures.map(resolve),
    })),
  );

  return { show, equipment: created.length, cues: cues.length };
}

// Wipes the database and loads the demo show. Exported so the test suite can run
// it against the in-memory DB; `npm run seed` runs it against MONGODB_URI.
async function seedDatabase() {
  await Promise.all([Show, Equipment, Cue, Incident, Runbook].map((m) => m.deleteMany({})));

  const { equipment, cues } = await loadShow({ SHOW, EQUIPMENT, CUES });
  await Runbook.insertMany(RUNBOOKS);

  return { shows: 1, equipment, cues, runbooks: RUNBOOKS.length };
}

// Adds the arena-scale show next to whatever is already there (the demo show is kept).
// Running it twice replaces the previous arena show instead of duplicating it.
async function seedArena() {
  const data = buildArenaShow();

  const old = await Show.find({ name: data.SHOW.name }, '_id').lean();
  const oldIds = old.map((s) => s._id);
  await Promise.all(
    [Equipment, Cue, Incident].map((m) => m.deleteMany({ showId: { $in: oldIds } })),
  );
  await Show.deleteMany({ _id: { $in: oldIds } });

  const { show, equipment, cues } = await loadShow(data);
  // Runbooks are global (one per equipment type and failure mode), so make sure they exist.
  if (!(await Runbook.countDocuments())) await Runbook.insertMany(RUNBOOKS);

  return { showId: String(show._id), equipment, cues };
}

async function main() {
  require('dotenv').config({ quiet: true });
  const { connectDB, disconnectDB } = require('../config/db');
  try {
    await connectDB(process.env.MONGODB_URI);
    if (process.argv.includes('--clean')) {
      const c = await seedDatabase();
      console.log(
        `Seeded (clean): ${c.shows} show, ${c.equipment} equipment, ${c.cues} cues, ${c.runbooks} runbooks`,
      );
    } else if (process.argv.includes('--arena')) {
      const c = await seedArena();
      console.log(`Added arena show: ${c.equipment} equipment, ${c.cues} cues`);
    } else {
      // Default: everything, so a fresh database is ready to explore straight away.
      const c = await seedDatabase();
      const a = await seedArena();
      // History first, while every item is still ok, so each snapshot is that failure on its own.
      const history = await addDemoHistory();
      const lines = [...history, ...(await addDemoIncidents())];
      console.log(
        `Seeded: 2 shows (${c.equipment} + ${a.equipment} equipment, ${c.cues} + ${a.cues} cues), ${c.runbooks} runbooks`,
      );
      lines.forEach((l) => console.log('  ' + l));
    }
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) main();

module.exports = { seedDatabase, seedArena };
