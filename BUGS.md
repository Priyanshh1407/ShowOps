# Bugs found and fixed

Each one was found by testing or by Code0, and each has a regression test unless it is purely visual.

## 1. A body over 100 KB returned 500 instead of 413

- **Found:** the break-it pass, by posting a 150 KB JSON body to `POST /api/shows`.
- **What went wrong:** `express.json({ limit: '100kb' })` throws an error with `type: 'entity.too.large'`. My error handler only knew about parse failures, so this fell through to the "unexpected error" branch: a 500 and a logged stack for what is really the caller's mistake.
- **Fix:** map it to `413 PAYLOAD_TOO_LARGE` in `middleware/errorHandler.js`.
- **Test:** `tests/api/errors.test.js`, written first and seen failing (500 instead of 413).

## 2. The report left out mitigated incidents (found by Code0)

- **Found:** I asked Code0 in Chat whether MTTM reads `mitigatedAt` and whether open incidents are excluded from every metric. It read the code and said MTTM was right, but that my `closed` filter also dropped incidents that were mitigated and not yet resolved, because `mitigated` counts as open.
- **What went wrong:** the spec only excludes open incidents from MTTR. I excluded them from all three, so real MTTA and MTTM data was thrown away.
- **Fix:** `buildReport` runs the metrics over all incidents. Each metric only averages incidents that reached its timestamp, so an open incident counts for MTTA or MTTM once it has them and never for MTTR.
- **Test:** `tests/engine/report.test.js` with fixed timestamps: a mitigated-but-open incident moves MTTA to 50 and MTTM to 280 and leaves MTTR at 1000, all worked out by hand.

## 3. Deleting a backup would have left a dangling reference (found by Code0)

- **Found:** before adding the `backup` field to Equipment, I asked Code0 what reads and writes `Equipment`. Its risk list included the one I would have missed: `remove` checked `feeds` but not `backup`.
- **What went wrong (would have):** deleting FOH-CON-B while FOH-CON still pointed at it would have left an id that points at nothing, and the engine could suggest a backup that no longer exists.
- **Fix:** `equipmentService.remove` also looks for items that name this one as their backup and returns `409 IN_USE` with `backupFor`.
- **Test:** `tests/api/equipment.test.js`, delete of a backup returns the 409.

## 4. A confusing error for a bad date

- **Found:** the break-it pass, posting `"date": "not-a-date"`.
- **What went wrong:** the response said `Invalid input: expected date, received Date`, which tells the user nothing.
- **Fix:** an explicit message in the Zod schema: `Enter a valid date, e.g. 2027-01-31`.
- **Test:** `tests/api/errors.test.js`.

## 5. Rig plot: fixture columns overlapped (visual)

- **Found:** the UI walkthrough, once a real show was on screen.
- **What went wrong:** in a small show the fixtures use the wide 110 px boxes, but the grid placed columns 78 px apart (the spacing for the arena show's narrow boxes), so neighbouring columns overlapped and `LED-WALL` was clipped.
- **Fix:** column spacing now follows the box width.
- **Test:** none, it is purely visual. I checked it in the browser.

## 6. React warning on the rig page (visual)

- **Found:** the browser console during the walkthrough: `React does not recognize the colorMode prop on a DOM element`.
- **What went wrong:** with React Flow 13.1 and React 18, the `colorMode="dark"` prop reaches a plain `div`. It only adds a `dark` class.
- **Fix:** pass `className="dark"` instead. The console is clean on every page.

## 7. Pressing L typed an "l" into the filter box (visual)

- **Found:** recording the demo. The L shortcut opens the Log incident modal, which focuses its filter box. The same keypress then landed in that box, so typing `DIM-3` produced `lDIM-3` and matched nothing.
- **Fix:** the handler now calls `preventDefault()` for L. It also ignores Ctrl, Cmd and Alt combinations, so Ctrl+L (focus the address bar) no longer opens the modal.
- **Test:** none, the client has no test runner. Checked in the browser.

## Not bugs, but I checked

- **Two people logging an incident on the same item at the same moment:** one gets 201 and the other 409 `ALREADY_FAILED`, because the equipment claim is a single atomic update.
- **A feeds change that makes a loop:** `PATCH PAR-1 feeds [DIM-3]` returns `422 CYCLE_DETECTED` with the path `PAR-1 → DIM-3 → PAR-1`. (My first attempt at this was not a loop at all: I had the demo rig's wiring wrong, which the cycle check was right about.)
- **HTML in a note:** stored as text and rendered by React as text, so it cannot run.
