# Code0 usage log (draft — moves into the README in Phase 7)

### 1. Trace the incident-create flow

- **Goal:** confirm that `POST /api/shows/:id/incidents` follows the layering rule
  (route → validate → controller → service → engine / models) and see exactly what it reads and writes.
- **How I used Code0:** Functions → "Name all features" → opened the **Business logic services** area for
  `priyanshh1407/showops` and read the map from Entry to Reads / Writes.
- **What it showed:** `incidentController.js` → `incidentService.js` → `blastRadius.js` (engine),
  `equipmentService.js`, `runbookService.js`, `showService.js` → the models and `incidentState.js` → the
  collections `cues`, `shows`, `equipments`, `incidents`, `runbooks`. Screenshots:
  [entry side](log1-incident-flow-entry.png), [reads/writes side](log1-incident-flow-writes.png).
- **What I verified myself:**
  - Correct: the service layer calls the pure engine and `runbookService`; `showService` and
    `equipmentService` handle the 404 and cross-show checks; no controller talks to a model directly.
  - **Wrong collection name:** Code0 shows `equipments`. The real collection is `equipment`; Mongoose
    treats "equipment" as uncountable and does not pluralise it (checked with `Equipment.collection.collectionName`).
  - **Wrong inferred edge:** a dashed (inferred) edge goes `blastRadius.js → cycle.js`. Neither engine file
    requires anything (`grep require( src/engine/*.js` returns nothing); only `equipmentService.js` imports `cycle.js`.
  - **Not shown:** the map starts at the controllers. The route file (`routes/incidents.js`), `validate.js` and
    `validators/incidents.js` are not in this area, so I checked those hops in the code. Reads and writes share
    one column, so it does not say that `incidents` is written while `runbooks` is only read, or that
    `equipment` is written twice (marked failed, then reset to `ok` if creation fails).
- **Engine purity check:** the **Incident impact engine** area shows `blastRadius.js`, `cycle.js` and
  `incidentState.js` with **no Reads / Writes column**: the engine never touches the database
  ([screenshot](phase2-engine-pure.png), [right side](phase2-engine-pure-right.png)). Every edge in that view
  matches a real `require` (7 service → engine imports, plus `incidentState.js → AppError.js`). Notably, this
  view does **not** draw the `blastRadius.js → cycle.js` edge that the services view inferred, so the two views
  disagree; the code agrees with this one.
- **Outcome:** the layering holds. No code change. Commit: `56ab389`.

### 2. CodeZero's feature naming ignored my model setting (friction, found and fixed)

- **Goal:** run Functions → "Name all features".
- **What happened:** every naming batch failed with "You're out of usage credits. Switch to another model",
  even after I switched the Chat model to Sonnet and then Haiku.
- **What I verified myself:** the CodeZero output log showed `naming: batch … failed on claude`. CodeZero's
  one-shot agent call starts Claude Code with no settings files and no model, so it falls back to Claude Code's
  built-in default, which my Pro plan rejects. I reproduced the exact error with
  `claude -p --setting-sources ""`, and the same command works with `ANTHROPIC_MODEL=claude-sonnet-5-5`.
- **Outcome:** set `ANTHROPIC_MODEL` as a user environment variable and restarted VS Code; naming then
  produced 12 features ([screenshot](code0-naming-fixed.png)). Worth reporting to Frigga: the Chat model
  picker does not reach feature naming.

### 3. Impact check before adding `backup` to Equipment (log #2)

- **Goal:** before the Phase 4 schema change, find everything that reads or writes `Equipment` and its
  `feeds` field, and what adding a `backup` reference could break.
- **How I used Code0:** Chat in Normal mode (read-only), one question. It searched the code index for `feeds`,
  found the uses of `Equipment`, read 4 files and searched for `backup`. Screenshots:
  [1](log2-backup-impact-1.png), [2](log2-backup-impact-2.png), [3](log2-backup-impact-3.png).
- **What it showed:** every file that grep also finds (model, both engine files, `equipmentService`, the
  validator, both seed files, `blastRadiusService`, `cueService`, `incidentService`, `showService`, the tests),
  with correct line numbers for the status writes in `incidentService` (26, 71, 135). Its risk list:
  1. **`remove` would leave a dangling backup**: it checks `feeds` but not `backup`. This was the easy one to
     miss, and it found it.
  2. Cross-show backup, 3. self-reference, 4. the validator must default `backup` to null,
  3. a backup that is itself in the affected set should not be suggested, 8. `cycle.js` should stay `feeds`-only.
- **What I verified myself** (`grep -rn feeds server/src`, every `require` of the Equipment model, then reading the files):
  - grep found nothing Code0 missed.
  - **Wrong: "adding FOH-CON-B changes the seed count."** FOH-CON-B is already one of the 42 seed items
    (`data.js` line 50, already fed by PD-2 on line 40). Phase 4 only adds the FOH-CON → FOH-CON-B `backup`
    link, so the count stays 42. It read the comment on line 26 as "the item is added later". It also said it
    had not checked unresolved codes; `seed/index.js` throws on any unknown code.
  - **Wrong: "the tests at blastRadius.test.js lines 35–82 will need updating."** Those are worked examples
    1, 3, 4, 5 and 6, and none of their failed items (DIM-3, PD-1, MH-3, PD-2) has a backup, so they stay
    `null`. Phase 4 only adds new tests (example 2 and the backup edge cases).
  - **Imprecise: "computeBlastRadius receives only feeds, so backup must be passed in."** The services pass
    whole equipment documents (`Equipment.find(...).lean()`), so `backup` reaches the engine with no service
    change; only the engine's rule 6 needs writing.
  - Not mentioned: the Incident snapshot already has a `backupSuggested` field, so the Incident model needs
    no change.
- **Outcome:** Phase 4 checklist: model, validator (nullable, same show, not itself), `equipmentService`
  (cross-show check on create/update **and the backup check in `remove`**), seed pass 2 link, engine rule 6
  (`backupSuggested` + `withBackup`), new tests. No code changed in this step.

### 4. Planned refactor: share the blast-radius loader (log #4)

- **Goal:** remove the duplicated "load equipment + cues, run the engine" code from
  `blastRadiusService.preview` and `incidentService.create`.
- **How I used Code0:** Chat in **Planned** mode, then ran the approved task. Plan: [log4-refactor-plan.md](log4-refactor-plan.md);
  result: [screenshot](log4-refactor-done.png).
- **What it showed:** a one-task plan adding `computeForShow(show, { failedId, failureMode })` to
  `blastRadiusService.js`, used by both callers; the claim and rollback in `create` stay in place; it noticed
  that `cueService.js` also calls the engine and left it out of scope on purpose. Its own report said honestly
  that no test targets `computeForShow` directly.
- **What I verified myself:** `npm test` before and after: 139/139 both times; read the diff line by line
  (only the two service files changed, unused requires removed, no require cycle); lint and Prettier clean.
- **What surprised me:** Code0 committed the change itself, and swept my uncommitted docs files into the same
  commit with a `Co-authored-by: Code-Zero` trailer. I split it into a code commit and a docs commit before pushing.
- **Outcome:** commit `80b7f02`.

### 5. Does the client match the API? (log #5)

I asked this twice. The first time was too early: the client didn't exist yet, so Code0 told me there was nothing to
check, then went and checked `server/scripts/smoke.js` against the routes instead and fixed its own earlier answer
about the backup feature ([1](log5-dry-run-1.png), [2](log5-dry-run-2.png), [3](log5-dry-run-3.png)).

The real run was in Chat (Normal mode) after I pushed the client in `e627657`. I asked it to list every API call the
client makes and check each one against the server routes and response shapes
([1](log5-client-api-check-1.png), [2](log5-client-api-check-2.png), [3](log5-client-api-check-3.png)).
It found 12 calls, all going through `client/src/api.js`, and matched each to its route, validator and the fields the
UI reads. No mismatch. It also started by saying its first answer ("client/ was empty") was wrong, because the push
hadn't been indexed when it first searched.

I grepped the client for `api.` myself and got the same 12. `api.js` defines five more that nothing calls yet
(`health`, `createShow`, `createCue`, `updateCue`, `deleteCue`), which it also said. I checked the response envelope
and the 204 handling against `errorHandler.js` and the controllers too.

Two things I wrote down but didn't change. The dashboard polls four endpoints every 5 seconds, and `listCues` re-runs
the blast-radius engine for each active incident every time, so that gets more expensive with more open incidents. It's
fine at 42 or 150 cues. And `getIncident` can return `equipment: null` if the item was deleted after the incident
resolved, since the server only blocks deleting items with open incidents. The incident page already handles that.

Nothing to fix, so no code change. I kept the entry because it shows the layers line up.

### 6. Report metrics (log #6)

After pushing the report (`7d28083`) I asked Chat, in Normal mode: does MTTM read `mitigatedAt` or `mitigatingAt`,
and are open incidents excluded from every metric? ([screenshot](log6-report-metrics.png))

First part was fine: MTTM reads `mitigatedAt` (`incidentState.js` line 94) and two tests pin it. The second part
found a real bug. In `report.js` I had filtered out every open incident before computing anything, but `mitigated`
counts as open. So an incident that was mitigated and not yet resolved never showed up in MTTM, even though it has a
`mitigatedAt`.

I went back to the spec: it says open incidents are excluded from **MTTR**, not from all three. So my filter was
stricter than it should be and was throwing away good MTTA and MTTM data. Code0 was right.

The fix was to compute the metrics over all incidents. Each metric only averages incidents that reached that
timestamp, so an open one counts towards MTTA or MTTM once it has them, and never towards MTTR because it has no
`resolvedAt`. Open incidents are still listed separately on the report. I added two tests with fixed times: a
mitigated-but-open incident moves MTTA to 50 and MTTM to 280 but leaves MTTR at 1000 (worked out by hand), and a
freshly detected one changes nothing. 185 tests pass.
