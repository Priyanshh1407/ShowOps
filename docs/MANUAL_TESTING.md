# Manual testing guide (Git Bash)

Run these before deploying. Every step is a command you paste into **Git Bash**, followed by the behaviour you should see. If a result differs, note the command, what you got and what you expected: it goes into [BUGS.md](../BUGS.md) with a regression test before the fix.

Allow about 45 minutes. You need **two Git Bash windows**: window A runs the server, window B runs the tests below.

Contents: [0 Start](#0-start-the-app) · [1 Automated](#1-automated-checks) · [2 Health and errors](#2-health-and-basic-errors) · [3 Shows and cue pointer](#3-shows-and-the-cue-pointer) · [4 Equipment](#4-equipment) · [5 Preview](#5-blast-radius-preview) · [6 Incident lifecycle](#6-incident-lifecycle) · [7 Cues](#7-cues) · [8 Report](#8-report) · [9 Hostile input](#9-hostile-input) · [10 UI checklist](#10-ui-checklist-browser) · [11 Fresh clone](#11-fresh-clone) · [12 Pre-deploy](#12-before-deploying)

---

## 0. Start the app

**Window A** (leave it running):

```bash
cd /d/Projects/ShowOps
npm run seed        # wipes the database, loads Neon Nights Live
npm run dev         # API on :4000, client on :5173
```

Expect: `Seeded: 1 show, 42 equipment, 40 cues, 7 runbooks`, then `server` and `client` lines, and "Local: http://localhost:5173".

**Window B**: paste this once. It defines the helpers every later step uses (no `jq` needed).

```bash
cd /d/Projects/ShowOps
API=http://localhost:4000/api
H='Content-Type: application/json'
# call: run curl and print the body, then the HTTP status
call() { curl -s -w '\n[HTTP %{http_code}]\n' "$@"; }
# pick: read JSON from stdin and print one expression, e.g.  ... | pick "j.data.length"
pick() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const j=JSON.parse(d);console.log(eval(process.argv[1]))})" "$1"; }
SHOW=$(curl -s $API/shows | pick "j.data.find(s=>s.name==='Neon Nights Live')._id")
# eq CODE: print an equipment id, e.g.  eq DIM-3
eq() { curl -s $API/shows/$SHOW/equipment | pick "j.data.find(e=>e.code==='$1')._id"; }
echo "SHOW=$SHOW"
```

Expect: `SHOW=` followed by a 24-character hex id.

---

## 1. Automated checks

```bash
cd /d/Projects/ShowOps/server
npm test
```

Expect: `Test Suites: 14 passed, 14 total` and `Tests: 187 passed, 187 total`.

```bash
npm run test:cov | grep -E "All files|src/engine|src/services"
```

Expect: `All files` around 96% statements, `src/engine` with **100** in the Lines column.

```bash
cd /d/Projects/ShowOps
npm run smoke | tail -2
```

Expect: `55 passed, 0 failed`. (It logs and resolves one DIM-3 incident, then puts the cue pointer back to 10. Run `npm run seed` in window A's folder afterwards if you want a clean report later.)

---

## 2. Health and basic errors

```bash
call $API/health
```

Expect: `{"data":{"status":"ok","db":"connected", ...}}` and `[HTTP 200]`.

```bash
call $API/nope
```

Expect: `{"error":{"code":"NOT_FOUND","message":"Route GET /api/nope not found"}}` and `[HTTP 404]`.

```bash
call $API/shows/not-an-id
```

Expect: `INVALID_ID` and `[HTTP 400]`.

```bash
call $API/shows/0123456789abcdef01234567
```

Expect: `NOT_FOUND` ("Show not found") and `[HTTP 404]`.

```bash
call -X POST $API/shows -H "$H" -d '{bad'
```

Expect: `Malformed JSON body` and `[HTTP 400]`.

---

## 3. Shows and the cue pointer

```bash
curl -s $API/shows | pick "j.data.map(s=>s.name+' open='+s.openIncidents).join('\n')"
```

Expect: `Neon Nights Live open=0` (and `Horizon World Tour open=0` if you ran `seed:arena`).

```bash
call -X POST $API/shows -H "$H" -d '{"name":"Test show","venue":"Test hall","date":"2027-01-31"}'
```

Expect: `[HTTP 201]` with the new show, `status` `planned`.

```bash
call -X POST $API/shows -H "$H" -d '{"name":"x","venue":"y","date":"not-a-date"}'
```

Expect: `[HTTP 400]`, `details.date` = `Enter a valid date, e.g. 2027-01-31`.

```bash
call -X PATCH $API/shows/$SHOW/cue -H "$H" -d '{"cue":12}'
curl -s $API/shows/$SHOW | pick "j.data.currentCue"
```

Expect: `[HTTP 200]`, then `12`.

```bash
call -X PATCH $API/shows/$SHOW/cue -H "$H" -d '{"cue":99}'
call -X PATCH $API/shows/$SHOW/cue -H "$H" -d '{"cue":-1}'
call -X PATCH $API/shows/$SHOW/cue -H "$H" -d '{"cue":3.5}'
curl -s $API/shows/$SHOW | pick "j.data.currentCue"
```

Expect: three `[HTTP 400]` (`No cue 99 in this show`, then two validation errors), and the pointer is still `12`.

```bash
call -X PATCH $API/shows/$SHOW/cue -H "$H" -d '{"cue":10}'
```

Expect: `[HTTP 200]`. Put the pointer back to 10 for the rest of the guide.

---

## 4. Equipment

```bash
curl -s $API/shows/$SHOW/equipment | pick "j.data.length"
```

Expect: `42`.

```bash
call -X POST $API/shows/$SHOW/equipment -H "$H" -d '{"code":"PAR-13","name":"PAR can 13","department":"lighting"}'
```

Expect: `[HTTP 400]` and `details.type` (type is required).

```bash
call -X POST $API/shows/$SHOW/equipment -H "$H" -d '{"code":"PD-1","name":"dup","type":"power","department":"power"}'
```

Expect: `[HTTP 409]`, `DUPLICATE`.

```bash
call -X POST $API/shows/$SHOW/equipment -H "$H" -d '{"code":"PAR-13","name":"PAR can 13","type":"fixture","department":"lighting","position":{"x":50,"y":31},"zone":"Truss 2"}'
```

Expect: `[HTTP 201]`, with `position` `{x:50,y:31}`.

```bash
NEW=$(eq PAR-13)
call -X PATCH $API/equipment/$NEW -H "$H" -d '{"position":{"x":101,"y":5}}'
```

Expect: `[HTTP 400]`, `details` mentions `position.x` (must be 0 to 100).

```bash
call -X PATCH $API/equipment/$NEW -H "$H" -d '{"position":null,"zone":null}'
```

Expect: `[HTTP 200]`, `position` is `null` (the item comes off the stage plan).

```bash
call -X DELETE $API/equipment/$NEW
```

Expect: `[HTTP 204]` (no body): an unused item deletes.

**Cycle check** (PAR-1 is fed by DIM-3, so DIM-3 cannot be fed by PAR-1):

```bash
call -X PATCH $API/equipment/$(eq PAR-1) -H "$H" -d "{\"feeds\":[\"$(eq DIM-3)\"]}"
```

Expect: `[HTTP 422]`, `CYCLE_DETECTED`, `path` = `["PAR-1","DIM-3","PAR-1"]`.

**In-use protection:**

```bash
call -X DELETE $API/equipment/$(eq DIM-3)
call -X DELETE $API/equipment/$(eq FOH-CON-B)
```

Expect: both `[HTTP 409]` `IN_USE`, with `details` listing what still depends on the item (`cues`, `fedBy`, `backupFor`, `openIncidents`). For FOH-CON-B it shows `fedBy: ["PD-2"]` and `backupFor: ["FOH-CON"]`.

---

## 5. Blast radius preview

The preview writes nothing.

```bash
call -X POST $API/shows/$SHOW/blast-radius/preview -H "$H" -d "{\"equipmentId\":\"$(eq DIM-3)\",\"failureMode\":\"no_output\"}" \
  | head -1 | pick "({sev:j.data.severity, blocked:j.data.blockedCues, degraded:j.data.degradedCues.length, next:j.data.nextAffectedCue, secs:j.data.secondsUntilImpact, backup:j.data.backupSuggested})"
```

Expect: `{ sev: 'SEV2', blocked: [ 22 ], degraded: 27, next: 12, secs: 240, backup: null }`.

```bash
call -X POST $API/shows/$SHOW/blast-radius/preview -H "$H" -d "{\"equipmentId\":\"$(eq FOH-CON)\",\"failureMode\":\"freeze\"}" \
  | head -1 | pick "({sev:j.data.severity, backup:j.data.backupSuggested, withBackupAffected:j.data.withBackup.affectedEquipment.length})"
```

Expect: `{ sev: 'SEV1', backup: 'FOH-CON-B', withBackupAffected: 0 }`: the console is a SEV1, but the backup clears the impact.

```bash
call -X POST $API/shows/$SHOW/blast-radius/preview -H "$H" -d "{\"equipmentId\":\"$(eq PAR-1)\",\"failureMode\":\"no_output\"}" | head -1 | pick "j.data.affectedEquipment"
```

Expect: `[ 'PAR-1' ]`: a fixture takes only itself down.

```bash
curl -s $API/shows/$SHOW/equipment | pick "j.data.filter(e=>e.status!=='ok').length"
```

Expect: `0` (the previews changed nothing).

```bash
call -X POST $API/shows/$SHOW/blast-radius/preview -H "$H" -d '{"equipmentId":"0123456789abcdef01234567","failureMode":"freeze"}'
call -X POST $API/shows/$SHOW/blast-radius/preview -H "$H" -d "{\"equipmentId\":\"$(eq DIM-3)\",\"failureMode\":\"explode\"}"
```

Expect: `[HTTP 404]` `NOT_FOUND`, then `[HTTP 400]` with `details.failureMode`.

---

## 6. Incident lifecycle

**Log an incident:**

```bash
INC=$(curl -s -X POST $API/shows/$SHOW/incidents -H "$H" -d "{\"equipmentId\":\"$(eq DIM-3)\",\"failureMode\":\"no_output\"}" | pick "j.data._id")
echo $INC
curl -s $API/incidents/$INC | pick "({sev:j.data.severity, status:j.data.status, cue:j.data.cueAtDetection, runbook:j.data.runbook&&j.data.runbook.title})"
```

Expect: an id, then `{ sev: 'SEV2', status: 'detected', cue: 10, runbook: 'Dimmer pack: no output' }`.

**The equipment is now marked failed, and a second report is refused:**

```bash
curl -s $API/shows/$SHOW/equipment | pick "j.data.find(e=>e.code==='DIM-3').status"
call -X POST $API/shows/$SHOW/incidents -H "$H" -d "{\"equipmentId\":\"$(eq DIM-3)\",\"failureMode\":\"no_output\"}"
```

Expect: `failed`, then `[HTTP 409]` `ALREADY_FAILED`.

**Two people at the same instant: one wins.**

```bash
for n in 1 2; do curl -s -o /dev/null -w "call $n -> %{http_code}\n" -X POST $API/shows/$SHOW/incidents -H "$H" -d "{\"equipmentId\":\"$(eq PD-2)\",\"failureMode\":\"power_loss\"}" & done; wait
```

Expect: one line `201` and one `409` (in either order). Clean up: `curl -s $API/shows/$SHOW/incidents | pick "j.data.find(i=>i.equipment.code==='PD-2')._id"` and take that incident forward later, or reseed.

**Illegal jump** (detected straight to resolved):

```bash
call -X PATCH $API/incidents/$INC/status -H "$H" -d '{"to":"resolved"}'
```

Expect: `[HTTP 409]`, `INVALID_TRANSITION`, `details`: `from: "detected"`, `allowed: ["acknowledged"]`.

```bash
call -X PATCH $API/incidents/$INC/status -H "$H" -d '{"to":"banana"}'
```

Expect: `[HTTP 400]`, `details.to` lists the valid options.

**Walk it forward:**

```bash
move() { curl -s -X PATCH $API/incidents/$INC/status -H "$H" -d "$1" | pick "j.data?j.data.status:j.error.code"; }
move '{"to":"acknowledged"}'
move '{"to":"mitigating"}'
```

Expect: `acknowledged`, then `mitigating`.

**Resolve needs a note or a finished runbook:**

```bash
move '{"to":"mitigated"}'
move '{"to":"resolved"}'
```

Expect: `mitigated`, then `RESOLVE_PRECONDITION` (no note and no runbook steps yet).

**Runbook steps** (this runbook has 5, numbered 0 to 4):

```bash
for i in 0 1 2; do curl -s -X PATCH $API/incidents/$INC/runbook-step -H "$H" -d "{\"stepIndex\":$i}" | pick "j.data.runbookProgress.length"; done
curl -s -X PATCH $API/incidents/$INC/runbook-step -H "$H" -d '{"stepIndex":1}' | pick "j.data.runbookProgress.length"
call -X PATCH $API/incidents/$INC/runbook-step -H "$H" -d '{"stepIndex":99}'
```

Expect: `1`, `2`, `3`; ticking step 1 again stays `3` (safe to repeat); step 99 gives `[HTTP 400]` `No such runbook step` with `Must be between 0 and 4`.

**Notes:**

```bash
call -X POST $API/incidents/$INC/timeline -H "$H" -d '{"text":"Called the venue electrician"}' | tail -1
call -X POST $API/incidents/$INC/timeline -H "$H" -d '{"text":"   "}' | tail -1
node -e "console.log(JSON.stringify({text:'x'.repeat(5000)}))" | curl -s -o /dev/null -w "5000 chars -> %{http_code}\n" -X POST $API/incidents/$INC/timeline -H "$H" --data-binary @-
```

Expect: `[HTTP 201]`, then `[HTTP 400]` (empty), then `5000 chars -> 400`.

**Resolve with a note, then review:**

```bash
move '{"to":"resolved","note":"Swapped to the spare pack"}'
curl -s $API/shows/$SHOW/equipment | pick "j.data.find(e=>e.code==='DIM-3').status"
move '{"to":"reviewed"}'
move '{"to":"reviewed"}'
```

Expect: `resolved`, then `ok` (the equipment recovered), then `reviewed`, then `INVALID_TRANSITION` (nothing comes after reviewed).

**The timeline tells the whole story:**

```bash
curl -s $API/incidents/$INC | pick "j.data.timeline.map(t=>t.kind+': '+t.text).join('\n')"
```

Expect: lines for `detected: DIM-3 no_output at cue 10, SEV2`, each status move, each runbook step, and your note, in time order.

**FOH-CON freeze keeps its backup suggestion on the incident:**

```bash
F=$(curl -s -X POST $API/shows/$SHOW/incidents -H "$H" -d "{\"equipmentId\":\"$(eq FOH-CON)\",\"failureMode\":\"freeze\"}" | pick "j.data._id")
curl -s $API/incidents/$F | pick "({sev:j.data.severity, backup:j.data.blastRadius.backupSuggested})"
```

Expect: `{ sev: 'SEV1', backup: 'FOH-CON-B' }`. Leave this one open for the report test, or resolve it the same way as above.

---

## 7. Cues

```bash
curl -s $API/shows/$SHOW/cues | pick "({total:j.data.length, c22:j.data.find(c=>c.number===22).status, c10:j.data.find(c=>c.number===10).status})"
```

Expect: `total: 40`, and each cue has a live `status` (`safe`, `degraded` or `blocked`) that reflects open incidents (with FOH-CON open, cue 10 is `degraded` or `blocked`).

```bash
call -X POST $API/shows/$SHOW/cues -H "$H" -d '{"number":41,"label":"Extra","startOffsetSec":4900}' | tail -1
call -X POST $API/shows/$SHOW/cues -H "$H" -d '{"number":41,"label":"Extra again","startOffsetSec":5000}' | tail -1
```

Expect: `[HTTP 201]`, then `[HTTP 409]` (`DUPLICATE`: cue numbers are unique per show).

```bash
C=$(curl -s $API/shows/$SHOW/cues | pick "j.data.find(c=>c.number===41)._id")
call -X PATCH $API/cues/$C -H "$H" -d '{"label":"Renamed"}' | tail -1
call -X PATCH $API/cues/$C -H "$H" -d '{}' | tail -1
call -X DELETE $API/cues/$C
```

Expect: `[HTTP 200]`, then `[HTTP 400]` (send at least one field), then `[HTTP 204]`.

---

## 8. Report

Start clean first, so the numbers are easy to check: in window A press Ctrl+C, run `npm run seed`, `npm run dev`, then in window B re-run the setup block from section 0. Then paste:

```bash
run() { # run CODE MODE SEVERITY-NOTE : log an incident and take it to resolved with 2 s between steps
  local id=$(curl -s -X POST $API/shows/$SHOW/incidents -H "$H" -d "{\"equipmentId\":\"$(eq $1)\",\"failureMode\":\"$2\"}" | pick "j.data._id")
  for step in '{"to":"acknowledged"}' '{"to":"mitigating"}' '{"to":"mitigated","note":"workaround"}' '{"to":"resolved","note":"fixed"}'; do
    sleep 2; curl -s -X PATCH $API/incidents/$id/status -H "$H" -d "$step" >/dev/null
  done; echo "$1 resolved ($id)"
}
run DIM-3 no_output
run MH-3 signal_loss
```

Expect: two lines, `DIM-3 resolved (...)` and `MH-3 resolved (...)`. (About 16 seconds.)

Leave two open, one half-way:

```bash
O1=$(curl -s -X POST $API/shows/$SHOW/incidents -H "$H" -d "{\"equipmentId\":\"$(eq DIM-3)\",\"failureMode\":\"no_output\"}" | pick "j.data._id")
sleep 2; curl -s -X PATCH $API/incidents/$O1/status -H "$H" -d '{"to":"acknowledged"}' >/dev/null
curl -s -X POST $API/shows/$SHOW/incidents -H "$H" -d "{\"equipmentId\":\"$(eq FOH-CON)\",\"failureMode\":\"freeze\"}" >/dev/null
```

Then read the report:

```bash
curl -s $API/shows/$SHOW/report | pick "({overall:j.data.overall, sev:j.data.bySeverity, repeat:j.data.repeatOffenders.map(r=>r.code+' x'+r.count), open:j.data.openIncidents.map(i=>i.equipmentCode+' '+i.status)})"
```

Expect (timings are approximate because each `sleep 2` plus the request time is a little over 2 s):

- `overall.count: 4`, `openCount: 2`
- `mttaSec` about **2** (all four have acknowledged times except FOH-CON, which has none, so it is left out of MTTA)
- `mttmSec` about **6** (only the two resolved ones reached mitigated)
- `mttrSec` about **8** (only the two resolved ones; open incidents never count)
- `sev`: one `SEV1` (FOH-CON) and the rest `SEV2` or `SEV3`, totalling 4
- `repeat: [ 'DIM-3 x2' ]`
- `open`: `[ 'DIM-3 acknowledged', 'FOH-CON detected' ]`

```bash
curl -s $API/shows/$SHOW/report | pick "j.data.byDepartment.map(d=>d.department+' done='+(d.count-d.openCount)+' open='+d.openCount+' mttr='+d.mttrSec).join('\n')"
```

Expect: one `lighting` line with `done=2 open=2`.

A show with no incidents gives nulls, never zeros or NaN:

```bash
call -X POST $API/shows -H "$H" -d '{"name":"Empty","venue":"v","date":"2027-02-02"}' | head -1 | pick "j.data._id" | xargs -I{} sh -c "curl -s $API/shows/{}/report" | pick "j.data.overall"
```

Expect: `{ count: 0, openCount: 0, mttaSec: null, mttmSec: null, mttrSec: null }`.

---

## 9. Hostile input

```bash
head -c 150000 /dev/zero | tr '\0' 'a' | sed 's/^/{"name":"/;s/$/"}/' | curl -s -w '\n[HTTP %{http_code}]\n' -X POST $API/shows -H "$H" --data-binary @-
```

Expect: `PAYLOAD_TOO_LARGE` and `[HTTP 413]` (never a 500).

```bash
call -X POST $API/incidents/$INC/timeline -H "$H" -d '{"text":"<img src=x onerror=alert(1)>"}' | tail -1
```

Expect: `[HTTP 201]`. The text is stored as plain text; in the UI it shows as text and no alert fires.

```bash
call -X POST $API/shows/$SHOW/incidents -H "$H" -d '{}'
call -X POST $API/shows/$SHOW/incidents -H "$H" -d '{"equipmentId":"abc","failureMode":"freeze"}'
call -X GET "$API/shows/$SHOW/cues?from=banana"
```

Expect: `[HTTP 400]` each, with a `details` object naming the bad field. No stack traces anywhere in any response.

**Database down.** Stop MongoDB access (for Atlas: change `MONGODB_URI` in `server/.env` to a wrong password, restart window A), then:

```bash
call $API/health
call $API/shows
```

Expect: `/health` returns `[HTTP 503]`; other routes return a `500`-class JSON error with a `requestId` and **no** stack trace or connection string. Restore the URI afterwards.

---

## 10. UI checklist (browser)

The browser steps cannot be typed, so tick these in a browser with dev tools open on **Console** (it must stay free of red errors on every page). Reseed first.

- [ ] **Shows** (`/shows`): both shows listed; creating a show with no name is blocked.
- [ ] **Dashboard**: cue 10 of 40; **Space** goes to 11, **←** goes back, can't go below 1; **L** opens the log modal, **Esc** closes it; reload keeps the cue.
- [ ] **Log incident**: type `DIM-3`; the preview shows SEV2, 13 items down, 1 blocked, 27 degraded, 04:00. **Overheat** always shows SEV1. Double-clicking _Log incident_ creates only one incident.
- [ ] **Incident page**: stepper offers only the next move; timestamps appear; runbook ticks survive a reload (wait for "saving…" to clear between clicks); empty note button is disabled; resolving sets the item back to normal on the Rig page.
- [ ] **Stage**: venue drawn top-down; click **PAR-5** and a dashed line traces back to power; click a zone and only its items stay bright; with DIM-3 open the 12 PARs turn amber and lose their beams; with FOH-CON failed, FOH-CON-B is green.
- [ ] **Stage (arena show)**: Beams and Numbers start off; turning Beams on stays smooth.
- [ ] **Rig**: five columns, nothing overlapping; click an item for its side panel; failed red, affected amber.
- [ ] **Cues**: 40 rows, current highlighted; filter by status, search `intro`; add, edit and two-step delete a cue; adding a duplicate number shows a message.
- [ ] **Report**: MTTA/MTTM/MTTR as `mm:ss`, department table, severity bars, repeat offenders, "still open" box; an empty show shows an empty state, not NaN.
- [ ] **Server down**: Ctrl+C window A while a page is open. Within 5 seconds the page shows a can't-reach-the-server state with Retry and keeps the last data; restart and it recovers.
- [ ] **Bad URLs**: `/nope` shows a not-found page; `/incidents/123` and `/shows/0123456789abcdef01234567` show an error panel with a way back, never a blank screen.
- [ ] **Two tabs**: advance the cue in one; the other catches up within 5 seconds.

---

## 11. Fresh clone

Do this on the final pushed commit, in a throwaway folder.

```bash
cd /tmp && rm -rf showops-fresh
git clone https://github.com/<you>/ShowOps.git showops-fresh && cd showops-fresh
npm install
cp server/.env.example server/.env        # then set MONGODB_URI in it
npm test | tail -5
npm run build | tail -3
git status --short
git ls-files | grep -E "(^|/)\.env$" || echo "no .env tracked"
git grep -n "mongodb+srv://[^<]" -- . ':!docs' ':!README.md' || echo "no connection strings"
```

Expect: `Tests: 187 passed`; the client build ends with `built in ...`; `git status --short` prints nothing; `no .env tracked`; `no connection strings`.

---

## 12. Before deploying

- [ ] Sections 1 to 11 pass and the browser console stayed clean.
- [ ] `npm run lint`, `npx prettier --check .`, `npm test` and `npm run build` pass on the final commit.
- [ ] Mongoose upgraded to 9 first (Mongoose 8's MongoDB driver has an advisory affecting `mongodb+srv`), then everything above rerun. See Phase 8 in [ROADMAP.md](ROADMAP.md).
- [ ] Atlas user created, network access set, the URI is in Render's environment variables only.
- [ ] `CLIENT_ORIGIN` on Render equals the client's real URL; `VITE_API_URL` on the client host ends in `/api`.
- [ ] SPA rewrite configured on the client host so `/shows/:id/report` survives a hard refresh.
- [ ] Seed run once against Atlas, then: `curl -s https://<render-url>/api/health` returns `connected`.
- [ ] Section 6 and 8 repeated against the live URL by setting `API=https://<render-url>/api`. The first request after idle can take about 30 seconds on Render's free tier, so call `/api/health` before a demo.
