# Code0 plan (Planned mode) — Extract the shared blast-radius loader

Copied from the Code0 Chat panel on 2026-12-20. Plan id `6b26d5861b66acaa64ceeba9`, task `302aff8f`.

## Context

`blastRadiusService.preview` and `incidentService.create` both load a show's equipment and cues and then call
`computeBlastRadius` with the same arguments. Two copies of that load-and-compute step can drift apart. This
change moves the step into one helper and makes both callers use it. Behaviour does not change.

## Approach

All work is in `server/src/services/`.

- `blastRadiusService.js`: add and export `computeForShow(show, { failedId, failureMode })`. It runs
  `Equipment.find({ showId: show._id }).lean()` and `Cue.find({ showId: show._id }).lean()`, then returns
  `computeBlastRadius({ equipment, cues, failedId, currentCue: show.currentCue, failureMode })`. It takes the show
  document the caller already loaded, so it does not fetch the show again.
- `blastRadiusService.js`: `preview` keeps its own `getShowOr404` and `assertRefsInShow` calls, then returns
  `computeForShow(show, { failedId: equipmentId, failureMode })`.
- `incidentService.js`: the `Cue` and `computeBlastRadius` requires have no remaining uses, so remove them. Add
  `const { computeForShow } = require('./blastRadiusService');`. Inside the existing `try`, replace the two find
  calls and the `computeBlastRadius` call with `const radius = await computeForShow(show, { failedId: equipmentId, failureMode });`.
  The claim on the equipment (`findOneAndUpdate`) and the rollback in `catch` stay where they are.
- No require cycle: `blastRadiusService` requires `showService`, `equipmentService` and the engine, and none of
  those require `incidentService`.

## Risks

Low: the same queries and arguments are used. Out of scope: `cueService.js` calls `computeBlastRadius` in its own
loop and is not changed. `assertRefsInShow` and `getShowOr404` stay in each caller, because `create` must run the
assert before the claim.

## Verification

`npm test -w server`: all existing tests must pass with no changes to test expectations. `Cue.find` and
`computeBlastRadius` should appear in `blastRadiusService.js` and not in `incidentService.js`.
