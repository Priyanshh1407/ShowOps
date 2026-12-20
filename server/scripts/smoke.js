// Hits every endpoint of a running API and prints one line per check.
//   npm run smoke                      (API on http://localhost:4000/api)
//   API_URL=https://your-api/api npm run smoke
// Run `npm run seed:clean` first: the checks expect the Neon Nights Live demo show at cue 10.
// It leaves one resolved DIM-3 incident behind and puts the cue pointer back to 10.

const BASE = (process.env.API_URL || 'http://localhost:4000/api').replace(/\/$/, '');
let passed = 0;
let failed = 0;

async function call(method, path, body, raw) {
  const res = await fetch(BASE + path, {
    method,
    headers: raw
      ? { 'Content-Type': 'application/json' }
      : body
        ? { 'Content-Type': 'application/json' }
        : {},
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function check(name, ok, detail) {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `   -> ${detail}`}`);
}

// expect(name, response, status, extra?) : the status must match, and `extra` is a predicate on body.
function expectRes(name, res, status, extra) {
  const ok = res.status === status && (!extra || extra(res.body));
  check(name, ok, `got ${res.status} ${JSON.stringify(res.body)?.slice(0, 160)}`);
  return res.body;
}

async function main() {
  console.log(`Smoke test against ${BASE}\n`);

  // Health and framework errors
  expectRes('GET  /health', await call('GET', '/health'), 200, (b) => b.data.db === 'connected');
  expectRes(
    'GET  /nope -> 404 NOT_FOUND',
    await call('GET', '/nope'),
    404,
    (b) => b.error.code === 'NOT_FOUND',
  );
  expectRes(
    'POST /shows malformed JSON -> 400',
    await call('POST', '/shows', null, '{bad'),
    400,
    (b) => b.error.code === 'VALIDATION_ERROR',
  );
  expectRes(
    'GET  /shows/123 -> 400 INVALID_ID',
    await call('GET', '/shows/123'),
    400,
    (b) => b.error.code === 'INVALID_ID',
  );

  // Shows
  const shows = expectRes(
    'GET  /shows',
    await call('GET', '/shows'),
    200,
    (b) => b.data.length >= 1,
  );
  const demo = shows.data.find((s) => s.name === 'Neon Nights Live');
  if (!demo) {
    console.log(
      '\nThe Neon Nights Live demo show is missing. Run `npm run seed:clean` and try again.',
    );
    process.exit(1);
  }
  const showId = demo._id;
  expectRes('GET  /shows?status=live', await call('GET', '/shows?status=live'), 200);
  expectRes(
    'GET  /shows/:id (counts)',
    await call('GET', `/shows/${showId}`),
    200,
    (b) => b.data.counts.equipment === 42 && b.data.counts.cues === 40,
  );
  const tmp = expectRes(
    'POST /shows',
    await call('POST', '/shows', { name: 'Smoke show', venue: 'Nowhere', date: '2027-01-01' }),
    201,
  );
  expectRes(
    'PATCH /shows/:id',
    await call('PATCH', `/shows/${tmp.data._id}`, { venue: 'Somewhere' }),
    200,
    (b) => b.data.venue === 'Somewhere',
  );
  expectRes(
    'POST /shows invalid -> 400',
    await call('POST', '/shows', { name: '' }),
    400,
    (b) => b.error.details,
  );
  expectRes('DELETE /shows/:id', await call('DELETE', `/shows/${tmp.data._id}`), 204);

  // Equipment
  const eq = (await call('GET', `/shows/${showId}/equipment`)).body.data;
  const id = Object.fromEntries(eq.map((e) => [e.code, e._id]));
  expectRes(
    'GET  /shows/:id/equipment (42 items)',
    await call('GET', `/shows/${showId}/equipment`),
    200,
    (b) => b.data.length === 42,
  );
  expectRes(
    'GET  /shows/:id/equipment?type=dimmer',
    await call('GET', `/shows/${showId}/equipment?type=dimmer`),
    200,
    (b) => b.data.length === 4,
  );
  const spare = expectRes(
    'POST /shows/:id/equipment',
    await call('POST', `/shows/${showId}/equipment`, {
      code: 'SMOKE-1',
      name: 'Smoke spare',
      type: 'dimmer',
      department: 'lighting',
    }),
    201,
  );
  expectRes(
    'POST same code again -> 409 DUPLICATE',
    await call('POST', `/shows/${showId}/equipment`, {
      code: 'SMOKE-1',
      name: 'x',
      type: 'dimmer',
      department: 'lighting',
    }),
    409,
    (b) => b.error.code === 'DUPLICATE',
  );
  expectRes(
    'PATCH equipment name',
    await call('PATCH', `/equipment/${spare.data._id}`, { name: 'Smoke spare 2' }),
    200,
  );
  expectRes(
    'PATCH backup = itself -> 400',
    await call('PATCH', `/equipment/${spare.data._id}`, { backup: spare.data._id }),
    400,
    (b) => b.error.details.backup,
  );
  expectRes(
    'PATCH feeds loop -> 422 CYCLE_DETECTED',
    await call('PATCH', `/equipment/${id['PAR-1']}`, { feeds: [id['DIM-3']] }),
    422,
    (b) => b.error.code === 'CYCLE_DETECTED',
  );
  expectRes(
    'PATCH feeds of unknown id -> 404',
    await call('PATCH', `/equipment/${spare.data._id}`, { feeds: ['0123456789abcdef01234567'] }),
    404,
  );
  expectRes(
    'DELETE equipment in use -> 409 IN_USE',
    await call('DELETE', `/equipment/${id['DIM-3']}`),
    409,
    (b) => b.error.code === 'IN_USE',
  );
  expectRes(
    'DELETE FOH-CON-B (is a backup) -> 409',
    await call('DELETE', `/equipment/${id['FOH-CON-B']}`),
    409,
    (b) => b.error.details.backupFor.includes('FOH-CON'),
  );
  expectRes('DELETE unused equipment', await call('DELETE', `/equipment/${spare.data._id}`), 204);

  // Cues
  expectRes(
    'GET  /shows/:id/cues (40)',
    await call('GET', `/shows/${showId}/cues`),
    200,
    (b) => b.data.length === 40,
  );
  expectRes(
    'GET  /shows/:id/cues?from=10&to=12',
    await call('GET', `/shows/${showId}/cues?from=10&to=12`),
    200,
    (b) => b.data.length === 3,
  );
  const cue = expectRes(
    'POST /shows/:id/cues',
    await call('POST', `/shows/${showId}/cues`, {
      number: 99,
      label: 'Smoke cue',
      startOffsetSec: 9000,
      fixtures: [id['PAR-1'], id['PAR-2']],
      criticalFixtures: [id['PAR-1']],
    }),
    201,
  );
  expectRes(
    'POST cue with non-fixture -> 422',
    await call('POST', `/shows/${showId}/cues`, {
      number: 98,
      label: 'Bad',
      startOffsetSec: 1,
      fixtures: [id['DIM-3']],
    }),
    422,
    (b) => b.error.code === 'NOT_A_FIXTURE',
  );
  expectRes(
    'PATCH cue',
    await call('PATCH', `/cues/${cue.data._id}`, { label: 'Smoke cue 2' }),
    200,
  );
  expectRes('DELETE cue', await call('DELETE', `/cues/${cue.data._id}`), 204);

  // Cue pointer
  expectRes(
    'PATCH /shows/:id/cue step +1',
    await call('PATCH', `/shows/${showId}/cue`, { step: 1 }),
    200,
    (b) => b.data.currentCue === 11,
  );
  expectRes(
    'PATCH /shows/:id/cue jump to 10',
    await call('PATCH', `/shows/${showId}/cue`, { cue: 10 }),
    200,
    (b) => b.data.currentCue === 10,
  );
  expectRes(
    'PATCH /shows/:id/cue to a missing cue -> 400',
    await call('PATCH', `/shows/${showId}/cue`, { cue: 99 }),
    400,
  );
  expectRes(
    'PATCH /shows/:id/cue both fields -> 400',
    await call('PATCH', `/shows/${showId}/cue`, { cue: 5, step: 1 }),
    400,
  );

  // Runbooks
  expectRes('GET  /runbooks (7+)', await call('GET', '/runbooks'), 200, (b) => b.data.length >= 7);
  const rb = await call('POST', '/runbooks', {
    equipmentType: 'audio',
    failureMode: 'generic',
    title: 'Audio: generic',
    steps: ['Check the cable', 'Swap the unit'],
  });
  check(
    'POST /runbooks (201, or 409 if it already exists)',
    [201, 409].includes(rb.status),
    `got ${rb.status}`,
  );
  expectRes(
    'POST /runbooks with 0 steps -> 400',
    await call('POST', '/runbooks', {
      equipmentType: 'audio',
      failureMode: 'generic',
      title: 'x',
      steps: [],
    }),
    400,
  );

  // Blast radius preview
  const dim = expectRes(
    'POST preview DIM-3 (SEV2, blocked [22])',
    await call('POST', `/shows/${showId}/blast-radius/preview`, {
      equipmentId: id['DIM-3'],
      failureMode: 'no_output',
    }),
    200,
    (b) =>
      b.data.severity === 'SEV2' &&
      b.data.blockedCues.join() === '22' &&
      b.data.secondsUntilImpact === 240,
  );
  check(
    '  preview DIM-3 has no backup',
    dim.data.backupSuggested === null && dim.data.withBackup === null,
    JSON.stringify(dim.data.backupSuggested),
  );
  expectRes(
    'POST preview FOH-CON (SEV1, backup FOH-CON-B)',
    await call('POST', `/shows/${showId}/blast-radius/preview`, {
      equipmentId: id['FOH-CON'],
      failureMode: 'freeze',
    }),
    200,
    (b) =>
      b.data.severity === 'SEV1' &&
      b.data.backupSuggested === 'FOH-CON-B' &&
      b.data.withBackup.blockedCues.length === 0,
  );
  expectRes(
    'POST preview bad failureMode -> 400',
    await call('POST', `/shows/${showId}/blast-radius/preview`, {
      equipmentId: id['DIM-3'],
      failureMode: 'explode',
    }),
    400,
  );

  // Incident lifecycle
  const inc = expectRes(
    'POST /shows/:id/incidents DIM-3',
    await call('POST', `/shows/${showId}/incidents`, {
      equipmentId: id['DIM-3'],
      failureMode: 'no_output',
    }),
    201,
    (b) => b.data.severity === 'SEV2' && b.data.status === 'detected' && b.data.runbookId,
  );
  const incId = inc.data._id;
  expectRes(
    'POST same equipment again -> 409 ALREADY_FAILED',
    await call('POST', `/shows/${showId}/incidents`, {
      equipmentId: id['DIM-3'],
      failureMode: 'no_output',
    }),
    409,
    (b) => b.error.code === 'ALREADY_FAILED',
  );
  expectRes(
    'GET  /shows/:id/incidents?status=detected',
    await call('GET', `/shows/${showId}/incidents?status=detected`),
    200,
    (b) => b.data.some((i) => i._id === incId),
  );
  expectRes(
    'GET  /incidents/:id (runbook attached)',
    await call('GET', `/incidents/${incId}`),
    200,
    (b) => b.data.runbook?.steps.length === 5,
  );
  expectRes(
    'GET  /shows/:id/cues shows live blocked cue 22',
    await call('GET', `/shows/${showId}/cues`),
    200,
    (b) => b.data.find((c) => c.number === 22).status === 'blocked',
  );
  expectRes(
    'PATCH status detected -> resolved -> 409 INVALID_TRANSITION',
    await call('PATCH', `/incidents/${incId}/status`, { to: 'resolved' }),
    409,
    (b) =>
      b.error.code === 'INVALID_TRANSITION' && b.error.details.allowed.join() === 'acknowledged',
  );
  expectRes(
    'PATCH status -> acknowledged',
    await call('PATCH', `/incidents/${incId}/status`, { to: 'acknowledged' }),
    200,
    (b) => b.data.status === 'acknowledged',
  );
  expectRes(
    'POST /incidents/:id/timeline note',
    await call('POST', `/incidents/${incId}/timeline`, { text: 'Smoke note' }),
    200,
  );
  expectRes(
    'PATCH runbook-step 0',
    await call('PATCH', `/incidents/${incId}/runbook-step`, { stepIndex: 0 }),
    200,
  );
  expectRes(
    'PATCH runbook-step 0 again (idempotent)',
    await call('PATCH', `/incidents/${incId}/runbook-step`, { stepIndex: 0 }),
    200,
  );
  expectRes(
    'PATCH runbook-step 99 -> 400',
    await call('PATCH', `/incidents/${incId}/runbook-step`, { stepIndex: 99 }),
    400,
  );
  expectRes(
    'PATCH status -> mitigating',
    await call('PATCH', `/incidents/${incId}/status`, { to: 'mitigating' }),
    200,
  );
  expectRes(
    'PATCH status -> mitigated (with note)',
    await call('PATCH', `/incidents/${incId}/status`, {
      to: 'mitigated',
      note: 'Swapped to spare dimmer',
    }),
    200,
  );
  expectRes(
    'PATCH status -> resolved',
    await call('PATCH', `/incidents/${incId}/status`, { to: 'resolved' }),
    200,
    (b) => b.data.status === 'resolved',
  );
  const after = (await call('GET', `/shows/${showId}/equipment`)).body.data.find(
    (e) => e.code === 'DIM-3',
  );
  check('DIM-3 is back to ok after resolve', after.status === 'ok', after.status);
  expectRes(
    'GET  /incidents/:id timeline has the whole story',
    await call('GET', `/incidents/${incId}`),
    200,
    (b) => b.data.timeline.length >= 6,
  );

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(
    `\nCould not reach ${BASE}: ${err.message}\nIs the server running? Try \`npm run dev\` in another terminal.`,
  );
  process.exit(1);
});
