const request = require('supertest');
const app = require('../../src/app');
const { seedRig, otherShow } = require('../helpers');

describe('cues API', () => {
  it('POST creates a cue', async () => {
    const { showId, ids } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/cues`)
      .send({
        number: 41,
        label: 'Encore',
        startOffsetSec: 4800,
        fixtures: [ids['PAR-1'], ids['LED-WALL']],
        criticalFixtures: [ids['PAR-1']],
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ number: 41, label: 'Encore' });
  });

  it('POST with a critical fixture that is not in fixtures returns 422 NOT_SUBSET', async () => {
    const { showId, ids } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/cues`)
      .send({
        number: 41,
        label: 'Encore',
        startOffsetSec: 4800,
        fixtures: [ids['PAR-1']],
        criticalFixtures: [ids['PAR-2']],
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NOT_SUBSET');
  });

  it('POST listing non-fixture equipment returns 422 NOT_A_FIXTURE', async () => {
    const { showId, ids } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/cues`)
      .send({ number: 41, label: 'Encore', startOffsetSec: 4800, fixtures: [ids['DIM-3']] });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NOT_A_FIXTURE');
    expect(res.body.error.details.fixtures).toEqual(['DIM-3']);
  });

  it('POST with a fixture from another show returns 422 CROSS_SHOW_REF', async () => {
    const { ids } = await seedRig();
    const other = await otherShow();

    const res = await request(app)
      .post(`/api/shows/${other._id}/cues`)
      .send({ number: 1, label: 'Open', startOffsetSec: 0, fixtures: [ids['PAR-1']] });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CROSS_SHOW_REF');
  });

  it('POST with a duplicate number returns 409 DUPLICATE', async () => {
    const { showId } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/cues`)
      .send({ number: 22, label: 'Again', startOffsetSec: 0 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  it('GET returns cues sorted by number, all safe when nothing is failing', async () => {
    const { showId } = await seedRig();

    const res = await request(app).get(`/api/shows/${showId}/cues`);

    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => c.number)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(res.body.data.every((c) => c.status === 'safe')).toBe(true);
  });

  it('GET marks cues blocked or degraded from open incidents, and filters by from/to', async () => {
    const { showId, ids } = await seedRig();
    await request(app)
      .post(`/api/shows/${showId}/incidents`)
      .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    const res = await request(app).get(`/api/shows/${showId}/cues?from=20&to=23`);
    const status = Object.fromEntries(res.body.data.map((c) => [c.number, c.status]));

    expect(status).toEqual({ 20: 'degraded', 21: 'degraded', 22: 'blocked', 23: 'degraded' });
  });

  it('PATCH re-checks the subset rule against the merged cue', async () => {
    const { cueIds, ids } = await seedRig();

    const res = await request(app)
      .patch(`/api/cues/${cueIds[40]}`)
      .send({ criticalFixtures: [ids['PAR-1']] }); // cue 40 only has FRT-1-4

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NOT_SUBSET');
  });

  it('DELETE removes a cue but refuses the current one', async () => {
    const { cueIds } = await seedRig(); // current cue is 10

    const current = await request(app).delete(`/api/cues/${cueIds[10]}`);
    const other = await request(app).delete(`/api/cues/${cueIds[39]}`);

    expect(current.status).toBe(409);
    expect(other.status).toBe(204);
  });
});
