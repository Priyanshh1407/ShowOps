const request = require('supertest');
const app = require('../../src/app');
const Show = require('../../src/models/Show');
const { seedRig, UNUSED_ID } = require('../helpers');

describe('shows API', () => {
  it('POST /api/shows creates a planned show', async () => {
    const res = await request(app)
      .post('/api/shows')
      .send({ name: '  Test Night ', venue: 'Hall A', date: '2027-02-01' });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Test Night', status: 'planned', currentCue: 0 });
  });

  it('POST /api/shows with missing fields returns 400 with field details', async () => {
    const res = await request(app).post('/api/shows').send({ name: 'No venue' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.error.details)).toEqual(expect.arrayContaining(['venue', 'date']));
  });

  it('GET /api/shows lists shows with their open-incident count, filterable by status', async () => {
    const { ids, showId } = await seedRig();
    await request(app)
      .post(`/api/shows/${showId}/incidents`)
      .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    const res = await request(app).get('/api/shows?status=live');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ name: 'Neon Nights Live', openIncidents: 1 });
  });

  it('a show can be ended and then restarted, keeping its cue and its start time', async () => {
    const { showId } = await seedRig();
    await request(app).patch(`/api/shows/${showId}/cue`).send({ cue: 12 });
    const live = await request(app).patch(`/api/shows/${showId}`).send({ status: 'live' });
    const ended = await request(app).patch(`/api/shows/${showId}`).send({ status: 'ended' });
    const again = await request(app).patch(`/api/shows/${showId}`).send({ status: 'live' });

    expect(ended.body.data.status).toBe('ended');
    expect(ended.body.data.endedAt).toBeTruthy();
    expect(again.body.data.status).toBe('live');
    expect(again.body.data.endedAt).toBeUndefined();
    expect(again.body.data.currentCue).toBe(12);
    expect(again.body.data.startedAt).toBe(live.body.data.startedAt);
  });

  it('GET /api/shows/:id returns the show with counts', async () => {
    const { showId } = await seedRig();

    const res = await request(app).get(`/api/shows/${showId}`);

    expect(res.status).toBe(200);
    expect(res.body.data.counts).toEqual({ equipment: 42, cues: 40, openIncidents: 0 });
  });

  it('GET /api/shows/:id: malformed id -> 400 INVALID_ID, unknown id -> 404 NOT_FOUND', async () => {
    const bad = await request(app).get('/api/shows/123');
    const missing = await request(app).get(`/api/shows/${UNUSED_ID}`);

    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_ID');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('PATCH /api/shows/:id to live sets startedAt once', async () => {
    const created = await request(app)
      .post('/api/shows')
      .send({ name: 'Soon', venue: 'Hall B', date: '2027-03-01' });
    const id = created.body.data._id;

    const live = await request(app).patch(`/api/shows/${id}`).send({ status: 'live' });
    const again = await request(app).patch(`/api/shows/${id}`).send({ status: 'live' });

    expect(live.body.data.startedAt).toBeTruthy();
    expect(again.body.data.startedAt).toBe(live.body.data.startedAt);
  });

  describe('cue pointer', () => {
    it('steps forward and back through existing cues', async () => {
      const { showId } = await seedRig(); // at cue 10

      const next = await request(app).patch(`/api/shows/${showId}/cue`).send({ step: 1 });
      const back = await request(app).patch(`/api/shows/${showId}/cue`).send({ step: -1 });

      expect(next.body.data.currentCue).toBe(11);
      expect(back.body.data.currentCue).toBe(10);
    });

    it('jumps to a cue or to 0 (pre-show)', async () => {
      const { showId } = await seedRig();

      const jump = await request(app).patch(`/api/shows/${showId}/cue`).send({ cue: 22 });
      const pre = await request(app).patch(`/api/shows/${showId}/cue`).send({ cue: 0 });

      expect(jump.body.data.currentCue).toBe(22);
      expect(pre.body.data.currentCue).toBe(0);
    });

    it('rejects a cue that does not exist and leaves the pointer unchanged', async () => {
      const { showId } = await seedRig();

      const res = await request(app).patch(`/api/shows/${showId}/cue`).send({ cue: 99 });

      expect(res.status).toBe(400);
      expect(res.body.error.details.cue).toBeDefined();
      expect((await Show.findById(showId)).currentCue).toBe(10);
    });

    it('rejects stepping past the last cue', async () => {
      const { showId } = await seedRig();
      await request(app).patch(`/api/shows/${showId}/cue`).send({ cue: 40 });

      const res = await request(app).patch(`/api/shows/${showId}/cue`).send({ step: 1 });

      expect(res.status).toBe(400);
      expect((await Show.findById(showId)).currentCue).toBe(40);
    });

    it('rejects a body with both cue and step', async () => {
      const { showId } = await seedRig();

      const res = await request(app).patch(`/api/shows/${showId}/cue`).send({ cue: 12, step: 1 });

      expect(res.status).toBe(400);
    });
  });

  it('DELETE /api/shows/:id is refused while an incident is open, then deletes everything', async () => {
    const { ids, showId } = await seedRig();
    const created = await request(app)
      .post(`/api/shows/${showId}/incidents`)
      .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    const refused = await request(app).delete(`/api/shows/${showId}`);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('IN_USE');

    const incidentId = created.body.data._id;
    for (const to of ['acknowledged', 'mitigating']) {
      await request(app).patch(`/api/incidents/${incidentId}/status`).send({ to });
    }
    await request(app)
      .patch(`/api/incidents/${incidentId}/status`)
      .send({ to: 'mitigated', note: 'spare pack' });
    await request(app).patch(`/api/incidents/${incidentId}/status`).send({ to: 'resolved' });

    const deleted = await request(app).delete(`/api/shows/${showId}`);
    expect(deleted.status).toBe(204);
    expect((await request(app).get(`/api/shows/${showId}/equipment`)).status).toBe(404);
  });
});
