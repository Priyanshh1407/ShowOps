const request = require('supertest');
const app = require('../../src/app');
const Equipment = require('../../src/models/Equipment');
const Incident = require('../../src/models/Incident');
const Runbook = require('../../src/models/Runbook');
const { seedRig, otherShow, UNUSED_ID } = require('../helpers');

const logIncident = (showId, body) =>
  request(app).post(`/api/shows/${showId}/incidents`).send(body);
const move = (id, to, note) =>
  request(app)
    .patch(`/api/incidents/${id}/status`)
    .send(note ? { to, note } : { to });

describe('blast radius preview', () => {
  it('returns the engine result for DIM-3 and writes nothing', async () => {
    const { showId, ids } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/blast-radius/preview`)
      .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      severity: 'SEV2',
      blockedCues: [22],
      nextAffectedCue: 12,
      secondsUntilImpact: 240,
    });
    expect(res.body.data.blockedCues.length + res.body.data.degradedCues.length).toBe(28);
    expect(await Incident.countDocuments()).toBe(0);
    expect((await Equipment.findById(ids['DIM-3'])).status).toBe('ok');
  });

  it('FOH-CON freeze: SEV1, suggests FOH-CON-B, and withBackup shows no impact', async () => {
    const { showId, ids } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/blast-radius/preview`)
      .send({ equipmentId: ids['FOH-CON'], failureMode: 'freeze' });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      severity: 'SEV1',
      nextAffectedCue: 10,
      backupSuggested: 'FOH-CON-B',
    });
    expect(res.body.data.withBackup).toMatchObject({
      affectedEquipment: [],
      blockedCues: [],
      degradedCues: [],
      nextAffectedCue: null,
    });
  });

  it('DIM-3 preview has no backup: backupSuggested and withBackup are null', async () => {
    const { showId, ids } = await seedRig();

    const res = await request(app)
      .post(`/api/shows/${showId}/blast-radius/preview`)
      .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    expect(res.body.data.backupSuggested).toBeNull();
    expect(res.body.data.withBackup).toBeNull();
  });

  it('logging a FOH-CON incident stores backupSuggested in the snapshot', async () => {
    const { showId, ids } = await seedRig();

    const res = await logIncident(showId, { equipmentId: ids['FOH-CON'], failureMode: 'freeze' });

    expect(res.status).toBe(201);
    expect(res.body.data.blastRadius.backupSuggested).toBe('FOH-CON-B');
    expect(res.body.data.severity).toBe('SEV1');
  });

  it('rejects equipment from another show with 422 CROSS_SHOW_REF', async () => {
    const { ids } = await seedRig();
    const other = await otherShow();

    const res = await request(app)
      .post(`/api/shows/${other._id}/blast-radius/preview`)
      .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CROSS_SHOW_REF');
  });
});

describe('POST /shows/:id/incidents', () => {
  it('on DIM-3 at cue 10: 201, SEV2, snapshot saved, runbook attached, DIM-3 failed', async () => {
    const { showId, ids } = await seedRig();

    const res = await logIncident(showId, { equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    expect(res.status).toBe(201);
    const incident = res.body.data;
    expect(incident).toMatchObject({
      severity: 'SEV2',
      severityOverridden: false,
      status: 'detected',
      cueAtDetection: 10,
    });
    expect(incident.blastRadius).toMatchObject({
      blockedCues: [22],
      nextAffectedCue: 12,
      secondsUntilImpact: 240,
    });
    expect(incident.blastRadius.affectedEquipment).toContain('PAR-4');
    expect(incident.blastRadius.reasons).toContain(
      'Cue 22 BLOCKED: critical fixture PAR-1 fed by DIM-3',
    );
    expect(incident.timestamps.detectedAt).toBeTruthy();
    expect(incident.timeline).toHaveLength(1);

    const runbook = await Runbook.findOne({ equipmentType: 'dimmer', failureMode: 'no_output' });
    expect(incident.runbookId).toBe(String(runbook._id));
    expect((await Equipment.findById(ids['DIM-3'])).status).toBe('failed');
  });

  it('a second incident on DIM-3 while one is open returns 409 ALREADY_FAILED', async () => {
    const { showId, ids } = await seedRig();
    await logIncident(showId, { equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    const res = await logIncident(showId, { equipmentId: ids['DIM-3'], failureMode: 'overheat' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_FAILED');
    expect(await Incident.countDocuments()).toBe(1);
  });

  it('two simultaneous requests (double-click) create only one incident', async () => {
    const { showId, ids } = await seedRig();
    const body = { equipmentId: ids['DIM-3'], failureMode: 'no_output' };

    const results = await Promise.all([logIncident(showId, body), logIncident(showId, body)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await Incident.countDocuments()).toBe(1);
  });

  it('flags a severity override that differs from the engine', async () => {
    const { showId, ids } = await seedRig();

    const res = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
      severity: 'SEV1',
    });

    expect(res.body.data).toMatchObject({ severity: 'SEV1', severityOverridden: true });
  });

  it('falls back to no runbook when nothing matches', async () => {
    const { showId, ids } = await seedRig();

    const res = await logIncident(showId, { equipmentId: ids['MH-3'], failureMode: 'overheat' });

    expect(res.status).toBe(201);
    expect(res.body.data.runbookId).toBeNull();
  });

  it('uses the generic runbook for the type when there is no exact match', async () => {
    const { showId, ids } = await seedRig();
    const generic = await Runbook.create({
      equipmentType: 'fixture',
      failureMode: 'generic',
      title: 'Fixture: generic',
      steps: ['Check it'],
    });

    const res = await logIncident(showId, { equipmentId: ids['MH-3'], failureMode: 'overheat' });

    expect(res.body.data.runbookId).toBe(String(generic._id));
  });

  it('validates the body: bad failure mode -> 400, unknown equipment -> 404', async () => {
    const { showId, ids } = await seedRig();

    const bad = await logIncident(showId, { equipmentId: ids['DIM-3'], failureMode: 'melted' });
    const missing = await logIncident(showId, { equipmentId: UNUSED_ID, failureMode: 'no_output' });

    expect(bad.status).toBe(400);
    expect(bad.body.error.details.failureMode).toBeDefined();
    expect(missing.status).toBe(404);
  });
});

describe('GET incidents', () => {
  it('lists open first, then SEV1 first, with the equipment attached', async () => {
    const { showId, ids } = await seedRig();
    await logIncident(showId, { equipmentId: ids['MH-3'], failureMode: 'no_output' }); // SEV3
    await logIncident(showId, { equipmentId: ids['PD-2'], failureMode: 'power_loss' }); // SEV1
    await logIncident(showId, { equipmentId: ids['DIM-3'], failureMode: 'no_output' }); // SEV2

    const res = await request(app).get(`/api/shows/${showId}/incidents`);

    expect(res.status).toBe(200);
    expect(res.body.data.map((i) => [i.severity, i.equipment.code])).toEqual([
      ['SEV1', 'PD-2'],
      ['SEV2', 'DIM-3'],
      ['SEV3', 'MH-3'],
    ]);
  });

  it('filters by severity', async () => {
    const { showId, ids } = await seedRig();
    await logIncident(showId, { equipmentId: ids['MH-3'], failureMode: 'no_output' });
    await logIncident(showId, { equipmentId: ids['DIM-3'], failureMode: 'no_output' });

    const res = await request(app).get(`/api/shows/${showId}/incidents?severity=SEV2`);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].equipment.code).toBe('DIM-3');
  });

  it('GET /incidents/:id returns the incident with its equipment and runbook', async () => {
    const { showId, ids } = await seedRig();
    const created = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });

    const res = await request(app).get(`/api/incidents/${created.body.data._id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.equipment.code).toBe('DIM-3');
    expect(res.body.data.runbook.steps).toHaveLength(5);
  });

  it('GET /incidents/:id: malformed id -> 400 INVALID_ID, unknown id -> 404', async () => {
    const bad = await request(app).get('/api/incidents/123');
    const missing = await request(app).get(`/api/incidents/${UNUSED_ID}`);

    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_ID');
    expect(missing.status).toBe(404);
  });
});

describe('incident lifecycle', () => {
  it('runs through to reviewed with one timeline entry per step and DIM-3 recovered', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });
    const id = body.data._id;

    const steps = [
      ['acknowledged'],
      ['mitigating'],
      ['mitigated', 'moved PARs to DIM-4'],
      ['resolved'],
      ['reviewed'],
    ];
    for (const [to, note] of steps) {
      const res = await move(id, to, note);
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe(to);
    }

    const final = await Incident.findById(id).lean();
    expect(Object.keys(final.timestamps).sort()).toEqual(
      [
        'detectedAt',
        'acknowledgedAt',
        'mitigatingAt',
        'mitigatedAt',
        'resolvedAt',
        'reviewedAt',
      ].sort(),
    );
    expect(final.mitigationNote).toBe('moved PARs to DIM-4');
    // 1 entry for detection + 1 per status change.
    expect(final.timeline.map((t) => t.text)).toEqual([
      expect.stringMatching(/^detected: DIM-3 no_output/),
      'detected -> acknowledged',
      'acknowledged -> mitigating',
      'mitigating -> mitigated: moved PARs to DIM-4',
      'mitigated -> resolved',
      'resolved -> reviewed',
    ]);
    expect((await Equipment.findById(ids['DIM-3'])).status).toBe('ok');
  });

  it('jumping from detected to resolved returns 409 INVALID_TRANSITION with the allowed list', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });

    const res = await move(body.data._id, 'resolved');

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'INVALID_TRANSITION',
      message: 'Cannot move from detected to resolved',
      details: { from: 'detected', to: 'resolved', allowed: ['acknowledged'] },
    });
  });

  it('resolve without a note or a finished runbook returns 409 RESOLVE_PRECONDITION', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });
    const id = body.data._id;
    for (const to of ['acknowledged', 'mitigating', 'mitigated']) await move(id, to);

    const res = await move(id, 'resolved');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESOLVE_PRECONDITION');
  });

  it('resolve is allowed once every runbook step is ticked', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });
    const id = body.data._id;
    for (const to of ['acknowledged', 'mitigating', 'mitigated']) await move(id, to);
    for (let stepIndex = 0; stepIndex < 5; stepIndex += 1) {
      await request(app).patch(`/api/incidents/${id}/runbook-step`).send({ stepIndex });
    }

    const res = await move(id, 'resolved');

    expect(res.status).toBe(200);
  });

  it('a stale move (already applied elsewhere) is refused with 409, not applied twice', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });
    const id = body.data._id;

    await move(id, 'acknowledged');
    const stale = await move(id, 'acknowledged');

    expect(stale.status).toBe(409);
    expect((await Incident.findById(id)).timeline).toHaveLength(2);
  });
});

describe('notes and runbook steps', () => {
  it('POST /incidents/:id/timeline adds a note; empty or 501-char text is refused', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });
    const id = body.data._id;

    const ok = await request(app)
      .post(`/api/incidents/${id}/timeline`)
      .send({ text: 'Spare on its way' });
    const empty = await request(app).post(`/api/incidents/${id}/timeline`).send({ text: '' });
    const long = await request(app)
      .post(`/api/incidents/${id}/timeline`)
      .send({ text: 'x'.repeat(501) });

    expect(ok.status).toBe(200);
    expect(ok.body.data.timeline.at(-1)).toMatchObject({ kind: 'note', text: 'Spare on its way' });
    expect(empty.status).toBe(400);
    expect(long.status).toBe(400);
  });

  it('ticking a runbook step is idempotent', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });
    const id = body.data._id;

    const first = await request(app)
      .patch(`/api/incidents/${id}/runbook-step`)
      .send({ stepIndex: 1 });
    const second = await request(app)
      .patch(`/api/incidents/${id}/runbook-step`)
      .send({ stepIndex: 1 });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.data.runbookProgress).toHaveLength(1);
    expect(second.body.data.timeline).toHaveLength(2); // detection + one step
    expect(second.body.data.timeline.at(-1)).toMatchObject({
      kind: 'runbook_step',
      text: 'Step 2 done: Check DMX indicator on the pack',
    });
  });

  it('refuses a step index outside the runbook', async () => {
    const { showId, ids } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });

    const res = await request(app)
      .patch(`/api/incidents/${body.data._id}/runbook-step`)
      .send({ stepIndex: 5 });

    expect(res.status).toBe(400);
    expect(res.body.error.details.stepIndex).toBeDefined();
  });
});

describe('snapshot', () => {
  it('stays unchanged after a cue is edited', async () => {
    const { showId, ids, cueIds } = await seedRig();
    const { body } = await logIncident(showId, {
      equipmentId: ids['DIM-3'],
      failureMode: 'no_output',
    });

    // Cue 22 no longer has critical fixtures, so a fresh preview would not block it.
    await request(app).patch(`/api/cues/${cueIds[22]}`).send({ criticalFixtures: [] });
    const preview = await request(app)
      .post(`/api/shows/${showId}/blast-radius/preview`)
      .send({ equipmentId: ids['DIM-3'], failureMode: 'no_output' });
    const saved = await request(app).get(`/api/incidents/${body.data._id}`);

    expect(preview.body.data.blockedCues).toEqual([]);
    expect(saved.body.data.blastRadius.blockedCues).toEqual([22]);
    expect(saved.body.data.blastRadius).toEqual(body.data.blastRadius);
  });
});
