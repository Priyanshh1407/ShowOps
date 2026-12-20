const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../src/app');

describe('GET /api/health', () => {
  it('returns 200 with the DB connected', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok', db: 'connected' } });
  });

  it('returns 503 when the DB is disconnected', async () => {
    const uri = mongoose.connection.client.s.url;
    await mongoose.disconnect();
    try {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ data: { status: 'error', db: 'disconnected' } });
    } finally {
      await mongoose.connect(uri, { runtimeAdapters: { os: require('os') } }); // see tests/setup.js
    }
  });
});

describe('error handling', () => {
  it('returns 404 NOT_FOUND in the standard error shape for an unknown route', async () => {
    const res = await request(app).get('/api/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/nope not found' },
    });
  });

  it('returns 400 VALIDATION_ERROR for a malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"bad json');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
