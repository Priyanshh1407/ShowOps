const request = require('supertest');
const app = require('../../src/app');
const { seedRig } = require('../helpers');

const runbook = (extra = {}) => ({
  equipmentType: 'audio',
  failureMode: 'generic',
  title: 'Audio: generic',
  steps: ['Check the cable', 'Swap the channel'],
  ...extra,
});

describe('runbooks API', () => {
  it('GET lists the seeded runbooks', async () => {
    await seedRig();

    const res = await request(app).get('/api/runbooks');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(7);
  });

  it('POST creates a runbook, including a generic one', async () => {
    const res = await request(app).post('/api/runbooks').send(runbook());

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ equipmentType: 'audio', failureMode: 'generic' });
  });

  it('POST with 13 steps or no steps returns 400', async () => {
    const tooMany = await request(app)
      .post('/api/runbooks')
      .send(runbook({ steps: Array.from({ length: 13 }, (_, i) => `Step ${i}`) }));
    const none = await request(app)
      .post('/api/runbooks')
      .send(runbook({ steps: [] }));

    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.details.steps).toBeDefined();
    expect(none.status).toBe(400);
  });

  it('POST with an existing type + failure mode returns 409 DUPLICATE', async () => {
    await seedRig();

    const res = await request(app)
      .post('/api/runbooks')
      .send(runbook({ equipmentType: 'dimmer', failureMode: 'no_output' }));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });
});
