const request = require('supertest');
const app = require('../../src/app');
const { buildArenaShow } = require('../../src/seed/arena');
const { seedDatabase, seedArena } = require('../../src/seed');
const { computeBlastRadius } = require('../../src/engine/blastRadius');
const { findCycle } = require('../../src/engine/cycle');
const Show = require('../../src/models/Show');
const Equipment = require('../../src/models/Equipment');
const Cue = require('../../src/models/Cue');

// Same trick as the demo-show engine tests: the code doubles as the _id.
const { EQUIPMENT, CUES } = buildArenaShow();
const equipment = EQUIPMENT.map((e) => ({ ...e, _id: e.code }));
const cues = CUES.map((c) => ({ ...c, _id: `cue-${c.number}` }));
const run = (failedId, currentCue, failureMode) =>
  computeBlastRadius({ equipment, cues, failedId, currentCue, failureMode });

describe('arena show data', () => {
  it('has the scale of a real arena tour: 346 items, 150 cues over about 2.5 hours', () => {
    expect(EQUIPMENT).toHaveLength(346);
    expect(CUES).toHaveLength(150);
    expect(CUES[149].startOffsetSec).toBe(149 * 60);
  });

  it('is deterministic: building it twice gives identical data', () => {
    expect(buildArenaShow()).toEqual(buildArenaShow());
  });

  it('has unique codes and every reference points at a real item', () => {
    const codes = new Set(EQUIPMENT.map((e) => e.code));
    const refs = [
      ...EQUIPMENT.flatMap((e) => [...e.feeds, ...(e.backup ? [e.backup] : [])]),
      ...CUES.flatMap((c) => [...c.fixtures, ...c.criticalFixtures]),
    ];

    expect(codes.size).toBe(EQUIPMENT.length);
    expect(refs.filter((r) => !codes.has(r))).toEqual([]);
  });

  it('cues use only fixtures and LED walls, and critical fixtures are a subset', () => {
    const type = new Map(EQUIPMENT.map((e) => [e.code, e.type]));

    for (const cue of CUES) {
      expect(cue.fixtures.every((f) => ['fixture', 'led_wall'].includes(type.get(f)))).toBe(true);
      expect(cue.criticalFixtures.every((f) => cue.fixtures.includes(f))).toBe(true);
      expect(new Set(cue.fixtures).size).toBe(cue.fixtures.length);
    }
  });

  it('places every item on the plan and no two items share a spot within a zone', () => {
    const seen = new Set();
    for (const e of EQUIPMENT) {
      expect(e.zone).toBeTruthy();
      expect(e.position.x).toBeGreaterThanOrEqual(0);
      expect(e.position.x).toBeLessThanOrEqual(100);
      expect(e.position.y).toBeGreaterThanOrEqual(0);
      expect(e.position.y).toBeLessThanOrEqual(100);
      const key = `${e.zone}@${e.position.x},${e.position.y}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('has no feed loops anywhere in the rig', () => {
    expect(equipment.filter((e) => findCycle(equipment, e._id))).toEqual([]);
  });
});

describe('blast radius at arena scale', () => {
  it('a sound-only failure leaves every cue untouched', () => {
    const result = run('PD-7', 1, 'power_loss');

    expect(result.affectedEquipment).toHaveLength(1 + 2 + 24); // PD-7, two desks, 24 amps
    expect(result.blockedCues).toEqual([]);
    expect(result.degradedCues).toEqual([]);
    expect(result.severity).toBe('SEV3');
  });

  it('a lighting console freeze takes the whole rig down but the backup covers it', () => {
    const result = run('FOH-CON', 1, 'freeze');

    // Every cue loses its lighting. Cues that also use an LED wall (fed by the video
    // server, not DMX) are only degraded; the rest are fully blocked.
    expect(result.severity).toBe('SEV1');
    expect(result.blockedCues[0]).toBe(1);
    expect(result.blockedCues.length + result.degradedCues.length).toBe(150);
    expect(result.degradedCues.length).toBeGreaterThan(0);
    expect(result.backupSuggested).toBe('FOH-CON-B');
    expect(result.withBackup.blockedCues).toEqual([]);
  });

  it('losing one DMX node only hurts the cues that use its fixtures', () => {
    const result = run('DMX-8', 1, 'no_output'); // the 24 strobes

    expect(result.affectedEquipment).toHaveLength(25);
    expect(result.blockedCues.length + result.degradedCues.length).toBeGreaterThan(0);
    expect(result.blockedCues.length + result.degradedCues.length).toBeLessThan(150);
  });

  it('stays fast: failing each of the 346 items in turn finishes quickly', () => {
    // Plain Node takes about 1 ms per failure (300-400 ms for all 346). Jest is several times slower
    // and machines vary, so these limits only catch an accidental O(n^2) blow-up, not small drift.
    const started = process.hrtime.bigint();
    let slowest = 0;

    for (const item of equipment) {
      const t0 = process.hrtime.bigint();
      run(item._id, 1, 'no_output');
      slowest = Math.max(slowest, Number(process.hrtime.bigint() - t0) / 1e6);
    }
    const totalMs = Number(process.hrtime.bigint() - started) / 1e6;

    expect(slowest).toBeLessThan(250); // worst single item
    expect(totalMs).toBeLessThan(20000); // all 346 together
  });
});

describe('seedArena', () => {
  it('adds the arena show next to the demo show and keeps the demo show', async () => {
    await seedDatabase();

    const counts = await seedArena();

    expect(counts).toMatchObject({ equipment: 346, cues: 150 });
    expect(await Show.countDocuments()).toBe(2);
    expect(await Equipment.countDocuments()).toBe(42 + 346);
    expect(await Cue.countDocuments()).toBe(40 + 150);
  });

  it('running it twice replaces the arena show instead of duplicating it', async () => {
    await seedDatabase();
    await seedArena();
    await seedArena();

    expect(await Show.countDocuments()).toBe(2);
    expect(await Equipment.countDocuments()).toBe(42 + 346);
  });

  it('resolves feeds and the FOH-CON backup for the arena show', async () => {
    await seedArena();
    const show = await Show.findOne({ name: 'Horizon World Tour' });

    const foh = await Equipment.findOne({ showId: show._id, code: 'FOH-CON' }).populate(
      'backup',
      'code',
    );
    const dim = await Equipment.findOne({ showId: show._id, code: 'DIM-1' });

    expect(foh.backup.code).toBe('FOH-CON-B');
    expect(foh.feeds).toHaveLength(8);
    expect(dim.feeds).toHaveLength(8);
  });

  it('the API handles the arena show: preview and the live cue list both answer quickly', async () => {
    await seedArena();
    const show = await Show.findOne({ name: 'Horizon World Tour' });
    const pd3 = await Equipment.findOne({ showId: show._id, code: 'PD-3' });

    const t0 = Date.now();
    const preview = await request(app)
      .post(`/api/shows/${show._id}/blast-radius/preview`)
      .send({ equipmentId: String(pd3._id), failureMode: 'power_loss' });
    const incident = await request(app)
      .post(`/api/shows/${show._id}/incidents`)
      .send({ equipmentId: String(pd3._id), failureMode: 'power_loss' });
    const cueList = await request(app).get(`/api/shows/${show._id}/cues`);
    const elapsed = Date.now() - t0;

    expect(preview.status).toBe(200);
    expect(incident.status).toBe(201);
    expect(cueList.status).toBe(200);
    expect(cueList.body.data).toHaveLength(150);
    expect(cueList.body.data.some((c) => c.status === 'blocked')).toBe(true);
    expect(elapsed).toBeLessThan(3000); // three requests including a 150-cue live status
  });
});
