const request = require('supertest');
const app = require('../../src/app');
const Equipment = require('../../src/models/Equipment');
const { seedRig, otherShow, UNUSED_ID } = require('../helpers');

const newItem = (extra = {}) => ({
  code: 'PAR-13',
  name: 'PAR wash 13',
  type: 'fixture',
  department: 'lighting',
  ...extra,
});

describe('equipment API', () => {
  it('POST creates an item in the show', async () => {
    const { showId } = await seedRig();

    const res = await request(app).post(`/api/shows/${showId}/equipment`).send(newItem());

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ code: 'PAR-13', showId, status: 'ok', feeds: [] });
  });

  it('POST with a missing field returns 400 with field details', async () => {
    const { showId } = await seedRig();
    const { type: _type, ...noType } = newItem();

    const res = await request(app).post(`/api/shows/${showId}/equipment`).send(noType);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.type).toBeDefined();
  });

  it('POST with a duplicate code returns 409 DUPLICATE', async () => {
    const { showId } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/equipment`)
      .send(newItem({ code: 'DIM-3' }));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  it('POST with feeds pointing at another show returns 422 CROSS_SHOW_REF', async () => {
    const { ids } = await seedRig();
    const other = await otherShow();

    const res = await request(app)
      .post(`/api/shows/${other._id}/equipment`)
      .send(newItem({ code: 'DIM-9', type: 'dimmer', feeds: [ids['PAR-1']] }));

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CROSS_SHOW_REF');
  });

  it('POST with a malformed feeds id returns 400 INVALID_ID', async () => {
    const { showId } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/equipment`)
      .send(newItem({ feeds: ['not-an-id'] }));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });

  it('GET lists equipment filtered by type and department', async () => {
    const { showId } = await seedRig();

    const res = await request(app).get(
      `/api/shows/${showId}/equipment?type=dimmer&department=lighting`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data.map((e) => e.code)).toEqual(['DIM-1', 'DIM-2', 'DIM-3', 'DIM-4']);
  });

  it('PATCH that would create a cycle returns 422 with the path, and saves nothing', async () => {
    const { ids } = await seedRig();

    const res = await request(app)
      .patch(`/api/equipment/${ids['PAR-1']}`)
      .send({ feeds: [ids['DIM-3']] });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CYCLE_DETECTED');
    expect(res.body.error.details.path).toEqual(['PAR-1', 'DIM-3', 'PAR-1']);
    expect((await Equipment.findById(ids['PAR-1'])).feeds).toHaveLength(0);
  });

  it('PATCH with valid fields updates the item', async () => {
    const { ids } = await seedRig();

    const res = await request(app)
      .patch(`/api/equipment/${ids['DIM-3']}`)
      .send({ name: 'Wash dimmer' });

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Wash dimmer');
  });

  it('PATCH cannot change status (only incidents do)', async () => {
    const { ids } = await seedRig();

    const res = await request(app)
      .patch(`/api/equipment/${ids['DIM-3']}`)
      .send({ status: 'failed' });

    expect(res.status).toBe(400); // nothing editable left after stripping status
    expect((await Equipment.findById(ids['DIM-3'])).status).toBe('ok');
  });

  it('PATCH: malformed id -> 400 INVALID_ID, unknown id -> 404 NOT_FOUND', async () => {
    const bad = await request(app).patch('/api/equipment/123').send({ name: 'x' });
    const missing = await request(app).patch(`/api/equipment/${UNUSED_ID}`).send({ name: 'x' });

    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_ID');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('DELETE of equipment in use returns 409 IN_USE with what refers to it', async () => {
    const { ids } = await seedRig();

    const res = await request(app).delete(`/api/equipment/${ids['DIM-3']}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IN_USE');
    expect(res.body.error.details.fedBy).toEqual(expect.arrayContaining(['PD-1', 'DMX-U2']));
  });

  it('DELETE of an unused item returns 204', async () => {
    const { showId } = await seedRig();
    const created = await request(app).post(`/api/shows/${showId}/equipment`).send(newItem());

    const res = await request(app).delete(`/api/equipment/${created.body.data._id}`);

    expect(res.status).toBe(204);
  });
});
