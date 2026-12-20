const { seedDatabase, seedArena } = require('../../src/seed');
const { addDemoIncidents, addDemoHistory } = require('../../src/seed/demoIncidents');
const Incident = require('../../src/models/Incident');

describe('addDemoIncidents', () => {
  it('opens one incident on each show and skips items that already failed on a second run', async () => {
    await seedDatabase();
    await seedArena();

    const first = await addDemoIncidents();
    expect(first).toHaveLength(2);
    expect(await Incident.countDocuments()).toBe(2);

    const second = await addDemoIncidents();
    expect(second.every((l) => l.includes('skipped'))).toBe(true);
    expect(await Incident.countDocuments()).toBe(2);
  });

  it('says so when a show is missing instead of throwing', async () => {
    await seedDatabase();
    const lines = await addDemoIncidents();
    expect(lines.some((l) => l.includes('show not found'))).toBe(true);
  });

  it('adds a finished history once, with believable times and a repeat offender', async () => {
    await seedDatabase();
    await seedArena();

    await addDemoHistory();
    await addDemoHistory(); // second run adds nothing
    const done = await Incident.find({ status: { $in: ['resolved', 'reviewed'] } }).lean();
    expect(done).toHaveLength(10);

    const bad = done.filter(
      (i) =>
        !(i.timestamps.acknowledgedAt > i.timestamps.detectedAt) ||
        !(i.timestamps.mitigatedAt > i.timestamps.acknowledgedAt) ||
        !(i.timestamps.resolvedAt > i.timestamps.mitigatedAt),
    );
    expect(bad).toHaveLength(0);
    // DIM-1 failed twice on Neon Nights and DIM-4 twice on the arena show.
    const counts = {};
    done.forEach((i) => (counts[String(i.equipmentId)] = (counts[String(i.equipmentId)] || 0) + 1));
    expect(Object.values(counts).filter((n) => n === 2)).toHaveLength(2);
    // None of it leaves equipment marked failed.
    expect(await require('../../src/models/Equipment').countDocuments({ status: 'failed' })).toBe(
      0,
    );
  });
});
