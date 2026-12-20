const request = require('supertest');
const app = require('../../src/app');
const Cue = require('../../src/models/Cue');
const { seedRig, otherShow } = require('../helpers');

async function newFixture(showId, code = 'PAR-99') {
  const res = await request(app)
    .post(`/api/shows/${showId}/equipment`)
    .send({ code, name: 'Late PAR', type: 'fixture', department: 'lighting' });
  return res.body.data._id;
}

const swap = (showId, body) =>
  request(app).post(`/api/shows/${showId}/cues/swap-fixture`).send(body);

describe('POST /shows/:id/cues/swap-fixture', () => {
  it('replaces the fixture only in the chosen cues', async () => {
    const { showId, ids, cueIds } = await seedRig();
    const to = await newFixture(showId);

    const res = await swap(showId, {
      fromId: ids['PAR-5'],
      toId: to,
      cueIds: [cueIds[12], cueIds[13]],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.updated).toBe(2);
    expect(res.body.data.cues.map((c) => c.number)).toEqual([12, 13]);
    const c12 = await Cue.findById(cueIds[12]).lean();
    const c14 = await Cue.findById(cueIds[14]).lean();
    expect(c12.fixtures.map(String)).toContain(to);
    expect(c12.fixtures.map(String)).not.toContain(ids['PAR-5']);
    expect(c14.fixtures.map(String)).toContain(ids['PAR-5']); // not chosen, untouched
    expect(c14.fixtures.map(String)).not.toContain(to);
  });

  it('keeps the critical flag on the replacement', async () => {
    const { showId, ids } = await seedRig();
    const critical = await Cue.findOne({ showId, criticalFixtures: ids['PAR-1'] }).lean();
    expect(critical).toBeTruthy();
    const to = await newFixture(showId);

    const res = await swap(showId, {
      fromId: ids['PAR-1'],
      toId: to,
      cueIds: [String(critical._id)],
    });

    expect(res.status).toBe(200);
    const after = await Cue.findById(critical._id).lean();
    expect(after.criticalFixtures.map(String)).toContain(to);
    expect(after.criticalFixtures.map(String)).not.toContain(ids['PAR-1']);
  });

  it('does not list the replacement twice if it is already in the cue', async () => {
    const { showId, ids, cueIds } = await seedRig();

    const res = await swap(showId, {
      fromId: ids['PAR-5'],
      toId: ids['PAR-6'],
      cueIds: [cueIds[12]],
    });

    expect(res.status).toBe(200);
    const c12 = await Cue.findById(cueIds[12]).lean();
    expect(c12.fixtures.map(String).filter((id) => id === ids['PAR-6'])).toHaveLength(1);
  });

  it('changes nothing if any chosen cue does not use the fixture (422 NOT_IN_CUE)', async () => {
    const { showId, ids, cueIds } = await seedRig();
    const to = await newFixture(showId);
    const before = await Cue.findById(cueIds[12]).lean();

    const res = await swap(showId, {
      fromId: ids['PAR-5'],
      toId: to,
      cueIds: [cueIds[12], cueIds[1]],
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NOT_IN_CUE');
    expect(res.body.error.details.cues).toEqual([1]);
    const after = await Cue.findById(cueIds[12]).lean();
    expect(after.fixtures.map(String)).toEqual(before.fixtures.map(String));
  });

  it('refuses a replacement that is not a fixture (422 NOT_A_FIXTURE)', async () => {
    const { showId, ids, cueIds } = await seedRig();
    const res = await swap(showId, {
      fromId: ids['PAR-5'],
      toId: ids['DIM-3'],
      cueIds: [cueIds[12]],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NOT_A_FIXTURE');
  });

  it('refuses swapping a fixture with itself, an empty cue list, and bad ids (400)', async () => {
    const { showId, ids, cueIds } = await seedRig();
    const same = await swap(showId, {
      fromId: ids['PAR-5'],
      toId: ids['PAR-5'],
      cueIds: [cueIds[12]],
    });
    const none = await swap(showId, { fromId: ids['PAR-5'], toId: ids['PAR-6'], cueIds: [] });
    const bad = await swap(showId, { fromId: 'x', toId: ids['PAR-6'], cueIds: [cueIds[12]] });
    expect([same.status, none.status, bad.status]).toEqual([400, 400, 400]);
  });

  it('refuses equipment from another show (422 CROSS_SHOW_REF)', async () => {
    const { ids, cueIds } = await seedRig();
    const other = await otherShow();
    const res = await swap(String(other._id), {
      fromId: ids['PAR-5'],
      toId: ids['PAR-6'],
      cueIds: [cueIds[12]],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CROSS_SHOW_REF');
  });

  it('returns 404 for a cue that belongs to another show', async () => {
    const { ids, cueIds } = await seedRig();
    const other = await otherShow();
    const a = await newFixture(String(other._id), 'A-1');
    const b = await newFixture(String(other._id), 'A-2');
    const res = await swap(String(other._id), { fromId: a, toId: b, cueIds: [cueIds[12]] });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(ids['PAR-5']).toBeTruthy();
  });
});
