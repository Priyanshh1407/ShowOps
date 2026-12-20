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

  it("DELETE of an item that is another item's backup returns 409 with backupFor", async () => {
    const { ids } = await seedRig();

    const res = await request(app).delete(`/api/equipment/${ids['FOH-CON-B']}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IN_USE');
    expect(res.body.error.details.backupFor).toEqual(['FOH-CON']);
    expect(await Equipment.findById(ids['FOH-CON-B'])).not.toBeNull();
  });

  it('PATCH sets and clears a backup; DELETE works once nothing points at it', async () => {
    const { showId, ids } = await seedRig();
    const spare = await request(app)
      .post(`/api/shows/${showId}/equipment`)
      .send(newItem({ code: 'DIM-5', type: 'dimmer' }));
    const spareId = spare.body.data._id;

    const set = await request(app)
      .patch(`/api/equipment/${ids['DIM-3']}`)
      .send({ backup: spareId });
    const blocked = await request(app).delete(`/api/equipment/${spareId}`);
    const cleared = await request(app)
      .patch(`/api/equipment/${ids['DIM-3']}`)
      .send({ backup: null });
    const removed = await request(app).delete(`/api/equipment/${spareId}`);

    expect(set.status).toBe(200);
    expect(set.body.data.backup).toBe(spareId);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details.backupFor).toEqual(['DIM-3']);
    expect(cleared.body.data.backup).toBeNull();
    expect(removed.status).toBe(204);
  });

  it('PATCH with itself as backup returns 400 VALIDATION_ERROR on the backup field', async () => {
    const { ids } = await seedRig();

    const res = await request(app)
      .patch(`/api/equipment/${ids['DIM-3']}`)
      .send({ backup: ids['DIM-3'] });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.backup).toBeDefined();
    expect((await Equipment.findById(ids['DIM-3'])).backup).toBeNull();
  });

  it('a backup from another show returns 422 CROSS_SHOW_REF on create and on update', async () => {
    const { showId, ids } = await seedRig();
    const other = await otherShow();
    const foreign = await request(app)
      .post(`/api/shows/${other._id}/equipment`)
      .send(newItem({ code: 'X-1' }));
    const foreignId = foreign.body.data._id;

    const created = await request(app)
      .post(`/api/shows/${showId}/equipment`)
      .send(newItem({ backup: foreignId }));
    const patched = await request(app)
      .patch(`/api/equipment/${ids['DIM-3']}`)
      .send({ backup: foreignId });

    expect(created.status).toBe(422);
    expect(created.body.error.code).toBe('CROSS_SHOW_REF');
    expect(created.body.error.details.backup).toEqual([foreignId]);
    expect(patched.status).toBe(422);
    expect(patched.body.error.code).toBe('CROSS_SHOW_REF');
  });

  it('a backup id that does not exist returns 404 NOT_FOUND', async () => {
    const { ids } = await seedRig();

    const res = await request(app)
      .patch(`/api/equipment/${ids['DIM-3']}`)
      .send({ backup: UNUSED_ID });

    expect(res.status).toBe(404);
    expect(res.body.error.details.backup).toEqual([UNUSED_ID]);
  });

  it('PATCH moves an item on the plan, and null takes it off', async () => {
    const { ids } = await seedRig();
    const url = `/api/equipment/${ids['PAR-1']}`;

    const moved = await request(app)
      .patch(url)
      .send({ position: { x: 12.5, y: 40 }, zone: 'Truss 3' });
    const cleared = await request(app).patch(url).send({ position: null, zone: null });

    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({ position: { x: 12.5, y: 40 }, zone: 'Truss 3' });
    expect(cleared.body.data.position).toBeNull();
    expect(cleared.body.data.zone).toBeNull();
  });

  it('PATCH rejects a position outside the plan and a zone that is too long', async () => {
    const { ids } = await seedRig();
    const url = `/api/equipment/${ids['PAR-1']}`;

    const outside = await request(app)
      .patch(url)
      .send({ position: { x: 101, y: 5 } });
    const partial = await request(app)
      .patch(url)
      .send({ position: { x: 5 } });
    const longZone = await request(app)
      .patch(url)
      .send({ zone: 'x'.repeat(61) });

    expect(outside.status).toBe(400);
    expect(outside.body.error.details['position.x']).toBeDefined();
    expect(partial.status).toBe(400);
    expect(longZone.status).toBe(400);
  });

  it('POST creates an unplaced item by default and accepts a position', async () => {
    const { showId } = await seedRig();

    const plain = await request(app).post(`/api/shows/${showId}/equipment`).send(newItem());
    const placed = await request(app)
      .post(`/api/shows/${showId}/equipment`)
      .send(newItem({ code: 'PAR-14', position: { x: 50, y: 31 }, zone: 'Truss 2' }));

    expect(plain.body.data.position).toBeNull();
    expect(placed.body.data.position).toEqual({ x: 50, y: 31 });
  });

  it('DELETE of an unused item returns 204', async () => {
    const { showId } = await seedRig();
    const created = await request(app).post(`/api/shows/${showId}/equipment`).send(newItem());

    const res = await request(app).delete(`/api/equipment/${created.body.data._id}`);

    expect(res.status).toBe(204);
  });
});
