const request = require('supertest');
const app = require('../../src/app');

// Found in the break-it pass (BUGS.md #1 and #2).
describe('request body problems', () => {
  it('an oversized body is a 413 PAYLOAD_TOO_LARGE, not a 500', async () => {
    const res = await request(app)
      .post('/api/shows')
      .send({ name: 'a'.repeat(150 * 1024), venue: 'v', date: '2027-01-01' });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('a bad date says what is wrong in plain words', async () => {
    const res = await request(app)
      .post('/api/shows')
      .send({ name: 'x', venue: 'y', date: 'not-a-date' });

    expect(res.status).toBe(400);
    expect(res.body.error.details.date).toBe('Enter a valid date, e.g. 2027-01-31');
  });
});
