# Testing the API

Three ways, from fastest to most hands-on. All commands run in Git Bash from the repo root.

## 1. Automated: Jest (no server, no Atlas)

```bash
cd server && npm test        # 167 tests against an in-memory MongoDB
npm run test:cov             # same, with a coverage table
```

## 2. Smoke test: every endpoint against a running server

```bash
npm run seed:clean           # demo show only: Neon Nights Live, 42 items, 40 cues, cue pointer at 10, no incidents
npm run dev                  # terminal 1: API on http://localhost:4000
npm run smoke                # terminal 2: 55 checks, one PASS/FAIL line each
```

It creates and deletes its own temporary items, runs a full DIM-3 incident from detected to resolved,
puts the cue pointer back to 10, and exits with code 1 if anything fails. Run `npm run seed:clean` again to
reset the data. To test a deployed API later: `API_URL=https://your-api.onrender.com/api npm run smoke`.

## 3. By hand with curl

Set two variables once (they stay for the terminal session):

```bash
API=http://localhost:4000/api
SHOW=$(curl -s $API/shows | node -pe "JSON.parse(require('fs').readFileSync(0)).data[0]._id")
```

Equipment ids are needed for most calls. This prints them as `CODE=id`:

```bash
curl -s $API/shows/$SHOW/equipment | node -pe "JSON.parse(require('fs').readFileSync(0)).data.map(e=>e.code+'='+e._id).join('\n')" | grep -E "^(DIM-3|FOH-CON|PAR-1)="
DIM3=<paste the DIM-3 id>
FOH=<paste the FOH-CON id>
```

| Endpoint                                            | Try this                                                                                                                                                   | Expect                                                                                                                                            |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                       | `curl -s $API/health`                                                                                                                                      | 200 `db: connected`                                                                                                                               |
| `GET /shows`, `GET /shows/:id`                      | `curl -s $API/shows/$SHOW`                                                                                                                                 | show plus `counts`                                                                                                                                |
| `POST /shows`                                       | `curl -s -X POST $API/shows -H 'Content-Type: application/json' -d '{"name":"Test","venue":"Hall","date":"2027-01-01"}'`                                   | 201                                                                                                                                               |
| `PATCH /shows/:id`, `DELETE /shows/:id`             | `-X PATCH -d '{"status":"ended"}'` (and `"live"` to restart; the cue and incidents are kept)                                                               | 200 / 204                                                                                                                                         |
| `PATCH /shows/:id/cue`                              | `curl -s -X PATCH $API/shows/$SHOW/cue -H 'Content-Type: application/json' -d '{"step":1}'`                                                                | `currentCue` 11. Use `{"cue":10}` to go back                                                                                                      |
| `GET /shows/:id/equipment`                          | `curl -s "$API/shows/$SHOW/equipment?type=dimmer"`                                                                                                         | 4 dimmers                                                                                                                                         |
| `POST /shows/:id/equipment`                         | body: `code, name, type, department` (optional `feeds`, `backup`)                                                                                          | 201, or 409 DUPLICATE                                                                                                                             |
| `PATCH /equipment/:id`                              | `{"backup":"<its own id>"}`                                                                                                                                | 400 on the backup field                                                                                                                           |
| `DELETE /equipment/:id`                             | `curl -s -X DELETE $API/equipment/$DIM3`                                                                                                                   | 409 IN_USE (fedBy, cues)                                                                                                                          |
| `GET /shows/:id/cues`                               | `curl -s "$API/shows/$SHOW/cues?from=10&to=12"`                                                                                                            | 3 cues with a live `status`                                                                                                                       |
| `POST /shows/:id/cues/swap-fixture`                 | body: `fromId, toId, cueIds[]` (replaces one fixture with another in just those cues, keeps the critical flag; all or nothing)                             | 200 `{updated, cues}`; 422 NOT_IN_CUE, NOT_A_FIXTURE; 404 unknown cue; 400 same fixture or empty list                                             |
| `POST /shows/:id/cues`, `PATCH`, `DELETE /cues/:id` | body: `number, label, startOffsetSec, fixtures[], criticalFixtures[]`                                                                                      | 201 / 200 / 204; 422 for non-fixtures                                                                                                             |
| `GET /runbooks`, `POST /runbooks`                   | body: `equipmentType, failureMode, title, steps[]`                                                                                                         | 7 seeded                                                                                                                                          |
| `POST /shows/:id/blast-radius/preview`              | `curl -s -X POST $API/shows/$SHOW/blast-radius/preview -H 'Content-Type: application/json' -d "{\"equipmentId\":\"$DIM3\",\"failureMode\":\"no_output\"}"` | SEV2, blocked `[22]`, 240 s                                                                                                                       |
| same with FOH-CON                                   | `"equipmentId":"$FOH","failureMode":"freeze"`                                                                                                              | SEV1, `backupSuggested: FOH-CON-B`                                                                                                                |
| `POST /shows/:id/incidents`                         | same body as preview                                                                                                                                       | 201; a second call gives 409 ALREADY_FAILED                                                                                                       |
| `GET /shows/:id/incidents`                          | `?status=detected&severity=SEV2` are optional filters (each open one also carries `liveRadius`, see below)                                                 | open incidents first                                                                                                                              |
| `GET /incidents/:id`                                |                                                                                                                                                            | incident plus equipment plus runbook, plus `liveRadius`                                                                                           |
| `PATCH /incidents/:id/status`                       | `{"to":"acknowledged"}`, then mitigating, mitigated, resolved. `{"to":"resolved"}` straight from detected gives 409 and lists the allowed state            |                                                                                                                                                   |
| `POST /incidents/:id/timeline`                      | `{"text":"Called the venue electrician"}`                                                                                                                  | 200                                                                                                                                               |
| `PATCH /incidents/:id/runbook-step`                 | `{"stepIndex":0}`                                                                                                                                          | step ticked, safe to repeat                                                                                                                       |
| `GET /shows/:id/report`                             | none                                                                                                                                                       | MTTA / MTTM / MTTR overall and per department, incidents per severity, repeat offenders, open incidents listed apart (excluded from the averages) |

Errors always look like `{ "error": { "code", "message", "details" } }`. Quick ones to try:
`curl -s $API/nope` (404), `curl -s $API/shows/123` (400 INVALID_ID),
`curl -s -X POST $API/shows -H 'Content-Type: application/json' -d '{bad'` (400, malformed JSON).

## Moving an item on the stage plan

```bash
curl -s -X PATCH $API/equipment/$DIM3 -H 'Content-Type: application/json' \
  -d '{"position":{"x":50,"y":31},"zone":"Truss 2"}'
```

`x` and `y` are 0 to 100 (x across the plan, y from the back wall to the back of the FOH area). Send `{"position":null}` to take an item off the plan. Out-of-range values return 400.

## The arena show (Phase 4b)

```bash
npm run seed:arena           # (already included in npm run seed) adds "Horizon World Tour": 346 items, 150 cues
```

Run `curl -s $API/shows` and use the other show's id as `$SHOW` to try the same calls on the bigger rig.
`npm run seed` wipes everything and loads both shows plus one demo incident each; `npm run seed:clean` loads the demo show alone, with no incidents.
