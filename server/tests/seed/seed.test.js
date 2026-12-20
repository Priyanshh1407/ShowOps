const { seedDatabase } = require('../../src/seed');
const Show = require('../../src/models/Show');
const Equipment = require('../../src/models/Equipment');
const Cue = require('../../src/models/Cue');
const Incident = require('../../src/models/Incident');
const Runbook = require('../../src/models/Runbook');

describe('seedDatabase', () => {
  it('loads 1 show, 42 equipment, 40 cues and 7 runbooks', async () => {
    const counts = await seedDatabase();

    expect(counts).toEqual({ shows: 1, equipment: 42, cues: 40, runbooks: 7 });
    expect(await Show.countDocuments()).toBe(1);
    expect(await Equipment.countDocuments()).toBe(42);
    expect(await Cue.countDocuments()).toBe(40);
    expect(await Runbook.countDocuments()).toBe(7);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('resolves feeds from codes to the right equipment ids (pass 2)', async () => {
    await seedDatabase();

    const dim3 = await Equipment.findOne({ code: 'DIM-3' }).populate('feeds', 'code');
    const fed = dim3.feeds.map((e) => e.code).sort();

    expect(fed).toEqual(Array.from({ length: 12 }, (_, i) => `PAR-${i + 1}`).sort());
  });

  it('resolves FOH-CON backup to FOH-CON-B and leaves every other backup null', async () => {
    await seedDatabase();

    const all = await Equipment.find().populate('backup', 'code');
    const withBackup = all.filter((e) => e.backup).map((e) => [e.code, e.backup.code]);

    expect(withBackup).toEqual([['FOH-CON', 'FOH-CON-B']]);
  });

  it('puts every item on the stage plan, inside the plan, with a zone', async () => {
    await seedDatabase();

    const all = await Equipment.find().lean();

    expect(all.every((e) => e.zone)).toBe(true);
    expect(
      all.every(
        (e) => e.position.x >= 0 && e.position.x <= 100 && e.position.y >= 0 && e.position.y <= 100,
      ),
    ).toBe(true);
    expect(all.find((e) => e.code === 'FOH-CON').zone).toBe('FOH');
    expect(all.find((e) => e.code === 'PAR-1').zone).toBe('Truss 2');
  });

  it('links cue fixtures and critical fixtures to the same show', async () => {
    await seedDatabase();
    const show = await Show.findOne();

    const cue22 = await Cue.findOne({ number: 22 }).populate('criticalFixtures', 'code showId');

    expect(cue22.startOffsetSec).toBe(21 * 120);
    expect(cue22.fixtures).toHaveLength(15); // 12 PAR + 2 STR + LED-WALL
    expect(cue22.criticalFixtures.map((e) => e.code).sort()).toEqual(
      Array.from({ length: 12 }, (_, i) => `PAR-${i + 1}`).sort(),
    );
    expect(cue22.criticalFixtures.every((e) => e.showId.equals(show._id))).toBe(true);
  });

  it('wipes existing data, so running it twice gives the same counts', async () => {
    await seedDatabase();
    const counts = await seedDatabase();

    expect(counts).toEqual({ shows: 1, equipment: 42, cues: 40, runbooks: 7 });
    expect(await Equipment.countDocuments()).toBe(42);
  });
});
