const request = require('supertest');
const app = require('../../src/app');
const Incident = require('../../src/models/Incident');
const { seedRig, UNUSED_ID } = require('../helpers');

const T0 = new Date('2026-12-21T14:00:00Z').getTime();
const at = (sec) => new Date(T0 + sec * 1000);

// Writes an incident straight to the DB with fixed timestamps.
const finished = (showId, equipmentId, status, ts, severity = 'SEV2') =>
  Incident.create({
    showId,
    equipmentId,
    failureMode: 'no_output',
    severity,
    status,
    cueAtDetection: 10,
    timestamps: Object.fromEntries(Object.entries(ts).map(([k, s]) => [k, at(s)])),
  });

describe('GET /shows/:id/report', () => {
  it('matches the hand calculation for two finished incidents and counts an open one only where it has timestamps', async () => {
    const { showId, ids } = await seedRig();
    // DIM-3 (lighting): ack 30 s, mitigated 300 s, resolved 900 s after detection.
    await finished(showId, ids['DIM-3'], 'resolved', {
      detectedAt: 0,
      acknowledgedAt: 30,
      mitigatedAt: 300,
      resolvedAt: 900,
    });
    // PD-1 (power): ack 90 s, mitigated 500 s, resolved 1500 s.
    await finished(
      showId,
      ids['PD-1'],
      'reviewed',
      {
        detectedAt: 2000,
        acknowledgedAt: 2090,
        mitigatedAt: 2500,
        resolvedAt: 3500,
      },
      'SEV1',
    );
    // Still open, acknowledged after 20 s: counts towards MTTA, but not MTTM or MTTR.
    await finished(
      showId,
      ids['DIM-3'],
      'mitigating',
      {
        detectedAt: 6000,
        acknowledgedAt: 6020,
      },
      'SEV3',
    );

    const res = await request(app).get(`/api/shows/${showId}/report`);

    expect(res.status).toBe(200);
    const r = res.body.data;
    expect(r.overall).toMatchObject({
      count: 3,
      openCount: 1,
      mttaSec: 47, // (30 + 90 + 20) / 3 = 46.7
      mttmSec: 400,
      mttrSec: 1200,
    });
    expect(r.byDepartment.map((d) => [d.department, d.mttrSec])).toEqual([
      ['lighting', 900],
      ['power', 1500],
    ]);
    expect(r.bySeverity).toEqual({ SEV1: 1, SEV2: 1, SEV3: 1 });
    expect(r.repeatOffenders).toEqual([expect.objectContaining({ code: 'DIM-3', count: 2 })]);
    expect(r.openIncidents).toHaveLength(1);
    expect(r.incidents).toHaveLength(3);
    expect(r.show.name).toBe('Neon Nights Live');
  });

  it('returns an empty report for a show with no incidents', async () => {
    const { showId } = await seedRig();

    const res = await request(app).get(`/api/shows/${showId}/report`);

    expect(res.status).toBe(200);
    expect(res.body.data.overall.mttrSec).toBeNull();
    expect(res.body.data.incidents).toEqual([]);
  });

  it('only counts the requested show', async () => {
    const { showId, ids } = await seedRig();
    await finished(showId, ids['DIM-3'], 'resolved', {
      detectedAt: 0,
      acknowledgedAt: 10,
      mitigatedAt: 20,
      resolvedAt: 30,
    });
    const { otherShow } = require('../helpers');
    const other = await otherShow();

    const res = await request(app).get(`/api/shows/${other._id}/report`);

    expect(res.body.data.totalIncidents).toBe(0);
  });

  it('404 for an unknown show and 400 for a malformed id', async () => {
    const missing = await request(app).get(`/api/shows/${UNUSED_ID}/report`);
    const bad = await request(app).get('/api/shows/nope/report');

    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    expect(bad.status).toBe(400);
  });
});
