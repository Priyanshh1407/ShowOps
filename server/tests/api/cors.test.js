const request = require('supertest');
const { parseOrigins } = require('../../src/config/cors');

describe('parseOrigins', () => {
  it('drops trailing slashes and spaces, and accepts a comma separated list', () => {
    expect(parseOrigins('https://showops.vercel.app/')).toEqual(['https://showops.vercel.app']);
    expect(parseOrigins(' https://a.app/ , https://b.app ')).toEqual([
      'https://a.app',
      'https://b.app',
    ]);
  });

  it('falls back to the local client when nothing usable is set', () => {
    expect(parseOrigins(undefined)).toEqual(['http://localhost:5173']);
    expect(parseOrigins(' , ')).toEqual(['http://localhost:5173']);
  });
});

describe('CORS with the origin as typed into a hosting dashboard', () => {
  function appWith(origin) {
    let app;
    const before = process.env.CLIENT_ORIGIN;
    process.env.CLIENT_ORIGIN = origin;
    jest.isolateModules(() => {
      app = require('../../src/app');
    });
    if (before === undefined) delete process.env.CLIENT_ORIGIN;
    else process.env.CLIENT_ORIGIN = before;
    return app;
  }

  it('still allows the site when CLIENT_ORIGIN has a trailing slash', async () => {
    const res = await request(appWith('https://showops.vercel.app/'))
      .get('/api/health')
      .set('Origin', 'https://showops.vercel.app');

    expect(res.headers['access-control-allow-origin']).toBe('https://showops.vercel.app');
  });

  it('answers the browser preflight for PATCH and DELETE', async () => {
    const res = await request(appWith('https://showops.vercel.app'))
      .options('/api/shows/abc')
      .set('Origin', 'https://showops.vercel.app')
      .set('Access-Control-Request-Method', 'DELETE')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-methods']).toMatch(/DELETE/);
    expect(res.headers['access-control-allow-methods']).toMatch(/PATCH/);
  });

  it('does not allow some other website', async () => {
    const res = await request(appWith('https://showops.vercel.app'))
      .get('/api/health')
      .set('Origin', 'https://evil.example');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
