# ShowOps

**When something breaks in the middle of a live concert, ShowOps tells the crew what else just broke, what is about to go wrong, and how many minutes they have to fix it.**

![Tests](https://img.shields.io/badge/tests-209%20passing-2ea44f) ![Coverage](https://img.shields.io/badge/coverage-94%25-2ea44f) ![Node](https://img.shields.io/badge/node-%E2%89%A520-339933) ![Stack](https://img.shields.io/badge/stack-MongoDB%20%C2%B7%20Express%20%C2%B7%20React%20%C2%B7%20Node-1f6feb)

![ShowOps dashboard with an open incident](docs/screenshots/dashboard.png)

**[Demo GIF](docs/demo.gif)** · **[Quick start](#quick-start)** · **[Manual testing guide](docs/MANUAL_TESTING.md)** · **[Live demo](https://showops-nine.vercel.app)** (the free server can take up to a minute to wake on the first visit)

## In plain English

_You do not need to know anything about concerts, lighting or software to follow this part._

### The thirty-second story

It is the first half of a sold-out show. The crowd is singing. Backstage, a grey metal box about the size of a suitcase quietly stops working.

Nobody in the audience notices. But that box was powering twelve of the stage lights, and the show has a plan: a long list of numbered moments called **cues** ("cue 22: the whole stage floods red"). Those twelve lights are needed in 28 of the moments still to come. One of them, cue 22, simply cannot happen without them. The first affected moment is **four minutes away**.

What happens next is usually this: someone shouts into a radio, three people try to remember what was plugged into that box, somebody flips through a binder, and the clock keeps running. The answer is in the crew's heads, so it is slow, it depends on who is on shift, and it falls apart under stress.

**ShowOps replaces the shouting with an answer.** Tell it what broke and, in under a second, it says what else went dark, which moments of the show are in danger, how many minutes are left, and what to try first.

### The idea behind it, in one picture

If you have ever had one dead bulb take out a whole string of Christmas lights, you already understand the core idea.

A show is thousands of those strings chained together: **wall power → power box → dimmer → light**. When something near the start of the chain dies, everything after it goes dark with it. ShowOps knows how the whole chain is wired, so when one link breaks it follows the wires for you and lists everything that just lost power. Then it checks that list against the running order of the show, to see which moments are now at risk.

### Why this is needed

- **Speed.** The crew has minutes, not hours. Working out the damage by hand is the slowest part of the response.
- **Pressure.** Under stress, people forget things. A checklist that appears on its own does not forget.
- **Learning.** Most crews never measure how fast they react. ShowOps records every step, so after the show you can see how long it took to notice a fault, make the show safe, and truly fix it.

### What it does, in five words

**Predict** the damage before it happens. **Prioritise** by how soon it matters. **Guide** the crew with a checklist. **Record** who did what and when. **Review** it all in a report after the show.

### Try it in two minutes

Open the app and press the **Guide** link at the top: it walks you through every screen and has a plain-English dictionary of the show-business words. Or follow the [demo script](#demo-script).

### What this project demonstrates

For anyone reading this to judge the work:

- **Turning a vague real-world problem into working software.** I took the way IT teams handle website outages and applied it to live events.
- **A complete product, not a demo.** A database, a server, a web interface, a report, and a built-in user guide, all working together and tested.
- **Quality and care.** 209 automated tests check the logic, and every bug I found is written up with how it was fixed.
- **Honest use of AI tools.** An AI code reviewer helped, and I recorded where it was right and where it was wrong.
- **Clear communication.** The limitations and trade-offs are stated openly.

<details>
<summary><b>Words used below, in plain terms</b></summary>

| Term                 | What it means here                                                                     |
| -------------------- | -------------------------------------------------------------------------------------- |
| Incident             | A piece of equipment failing during a show                                             |
| Blast radius         | Everything affected by one failure, like the damage area of a blown fuse               |
| Cue                  | One moment in the show's running order, such as "lights change for the second song"    |
| Dimmer pack          | A box that controls how much power each light gets, like a dimmer switch for a dozen   |
| PAR can              | A simple stage spotlight shaped like a tin can                                         |
| Severity (SEV1-3)    | How urgent: SEV1 is act now, SEV3 is can wait                                          |
| Runbook              | A step-by-step checklist for fixing a known kind of failure                            |
| Mitigated / resolved | Mitigated: the show can carry on with a workaround. Resolved: the fault is truly fixed |
| MTTA / MTTM / MTTR   | Average time to notice, to make the show safe, and to fully fix a problem              |
| API                  | The way the web page and the server talk to each other                                 |

</details>

## Contents

[The scenario](#the-scenario) · [Features](#features) · [Quick start](#quick-start) · [Architecture](#architecture) · [Blast radius engine](#how-the-blast-radius-engine-works) · [Incident lifecycle](#incident-lifecycle) · [Setup](#setup) · [Run](#run) · [Demo script](#demo-script) · [API reference](#api-reference) · [Testing](#testing) · [Bugs found and fixed](#bugs-found-and-fixed) · [Code0](#ai-development-experience-with-code0) · [Design decisions](#design-decisions-and-trade-offs) · [Deploying](docs/DEPLOY.md) · [Known limitations](#known-limitations) · [Roadmap](#what-id-build-next)

> **Short on time?** Read [The scenario](#the-scenario) (1 minute), run the [Demo script](#demo-script) (2 minutes), then skim [Bugs found and fixed](#bugs-found-and-fixed). That is the whole story.

## The scenario

The same story, with the real numbers ShowOps produces. It is cue 10 of a 40-cue show and a dimmer pack goes dark. The pack feeds twelve PAR cans. Those PARs appear in 28 of the cues still to come, and cue 22 cannot run without them. The first affected cue starts in four minutes.

Working that out by hand, while the show is running, is slow and error-prone. ShowOps answers it immediately, for the failure above:

| Question                  | Answer                                                                    |
| ------------------------- | ------------------------------------------------------------------------- |
| How serious is it?        | **SEV2**                                                                  |
| What went down?           | 13 items: the pack and its 12 PARs                                        |
| Which cues are affected?  | 1 blocked (cue 22) and 27 degraded                                        |
| How long is there?        | **4:00** until the first affected cue                                     |
| What should the crew do?  | A five-step runbook, ready to tick off                                    |
| Is there a way around it? | The standby item if one exists, and the impact if the show switches to it |

The incident is then tracked through acknowledgement, mitigation and resolution, and the post-show report shows how quickly the crew responded.

The process is borrowed from software incident response:

| Site reliability engineering | Live production                                                        |
| ---------------------------- | ---------------------------------------------------------------------- |
| Incident with a severity     | A failure rated SEV1, SEV2 or SEV3 by how soon a cue is affected       |
| Blast radius                 | Everything downstream of the failed item, and every cue that needs it  |
| Runbook                      | A per-failure checklist, for example "Dimmer pack: no output"          |
| Lifecycle                    | detected, acknowledged, mitigating, mitigated, resolved, reviewed      |
| MTTA / MTTM / MTTR           | Time to acknowledge, to make the show safe, and to fully fix the fault |
| Postmortem                   | The post-show report                                                   |

## Features

Everything below reacts to the same live incident state, so a failure shows up on every page at once.

|                                                                                                                                                                               |                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What-if preview.** Severity, blocked cues and time to impact before anything is saved.                                                                                      | **Incident workflow.** A stepper that offers only legal moves, a runbook checklist and a note timeline. ![incident](docs/screenshots/incident.png) |
| **Stage plan.** A top-down venue plan with trusses, wings and FOH. Affected lights go dark and a click traces the cabling back to power. ![stage](docs/screenshots/stage.png) | **Rig plot.** The rig as a signal-flow graph, from power to fixtures. ![rig](docs/screenshots/rig.png)                                             |
| **Cue list.** Live status per cue, search, filters, add and edit. ![cues](docs/screenshots/cues.png)                                                                          | **Post-show report.** MTTA, MTTM and MTTR by department, severity counts, repeat offenders. ![report](docs/screenshots/report.png)                 |

Also:

- **Dashboard** with the current cue, a countdown to the next affected cue, an impact-by-cue chart and open incidents ordered by severity. Keyboard: **Space** next cue, **←** back, **L** log an incident. It polls every 5 seconds.
- **Backup suggestion.** If the failed item has a healthy standby, the engine recommends it and recomputes the impact as if it took over. FOH-CON freezing is SEV1, but with FOH-CON-B the impact is zero.
- **Two seeded shows:** a 42-item club show for learning the system, and a 346-item arena tour with 150 cues to demonstrate the engine at scale. Each starts with an earlier history of finished incidents, so the report has real numbers, plus one open incident.
- **Show management.** The first screen is always the list of shows. **Go live**, **End show** and **Restart show** change a show's status, from the list or from the top of its dashboard (ending asks twice). A restarted show resumes at the same cue with its incidents intact. **Open dashboard** goes into it.
- **Last-minute changes to the rig.** Add, edit or remove equipment from the Rig or Stage page: pick what powers it and its zone from dropdowns, and a new light is placed on the stage plan beside its neighbours. Removing something that is still in use is refused with the reason.
- **Bulk swap in cues.** Replace one fixture with another (existing or brand new, with a choice of power source) in only the cues you pick, in one step. It is all-or-nothing: if any chosen cue does not use the old fixture, nothing changes.
- **Live blast radius.** An open incident is recomputed from the rig as it is now, so a light plugged in after the failure still shows as affected, while the saved record of what the crew saw never changes. Clicking a power source on the Rig highlights everything it powers.
- **In-app Guide** (top right): step-by-step tables for every screen with what you should see, and a plain-English glossary of the concert terms (cue, truss, FOH, DMX and so on). It works on the deployed site with no setup.
- **Works on phones and tablets**, and **Esc** closes any popup.
- **Loading and error states** throughout: a cue-chase loader, skeletons, a "waking the server" message, and retry on failure.

## Quick start

```bash
git clone <this repo> && cd ShowOps
npm install
cp server/.env.example server/.env    # set MONGODB_URI (local MongoDB or Atlas)
npm run seed && npm run dev           # open http://localhost:5173
```

Full setup notes are [below](#setup).

## Architecture

Four layers, one rule: each layer talks only to the next, and the part that matters most (the engine) talks to nobody.

**Stack:** MongoDB with Mongoose 9 · Express 4 · React 18 with Vite · Node 20.19+ · Zod 4 · React Flow · Tailwind CSS 4 · Jest 30 and Supertest with an in-memory MongoDB.

```mermaid
flowchart LR
  UI[React + Vite] -->|JSON over HTTP, polling every 5s| API[Express]
  API --> V[Zod validate]
  V --> C[Controller]
  C --> S[Service]
  S --> E[Pure engine]
  S --> M[(MongoDB)]
```

**Request flow, "log an incident".** `POST /api/shows/:id/incidents` passes the route and schema validation and reaches a controller that only reads the request and sends the response. `incidentService` then loads the rig and cues, calls the pure `computeBlastRadius`, claims the equipment with one atomic update, saves the incident with a snapshot of the radius, and attaches the matching runbook. Any error is returned by a single handler in one shape: `{ error: { code, message, details } }`.

<details>
<summary>Folder structure</summary>

```
server/src/
  routes/       URL to controller, with validation attached
  validators/   Zod schemas
  controllers/  read the request, send the response
  services/     business rules: transitions, ownership checks, metrics fetching
  engine/       pure functions: blastRadius, cycle, incidentState, report
  models/       Mongoose schemas
  middleware/   validate, asyncHandler, errorHandler
  seed/         demo show, arena show, stage placement
client/src/
  pages/        Dashboard, Incident, Stage, Rig, Cues, Report, Shows
  components/   shell, loaders, modals, cards, chart
```

</details>

## How the blast radius engine works

The most interesting part of the project fits in one function.

`computeBlastRadius({ equipment, cues, failedId, currentCue, failureMode })` is a pure function: plain objects in, a result out, with no database or framework access.

1. **Traverse downstream.** Breadth-first search along `feeds` from the failed item. Every input is treated as required, so anything reachable is affected. The affected set is also the visited set, so an item reachable by two paths is counted once and a loop cannot cause infinite traversal.
2. **Window.** Only cues from the current one onwards are considered.
3. **Classify cues.** Blocked if a critical fixture is affected, degraded if only non-critical fixtures are, safe otherwise.
4. **Urgency.** Seconds from the current cue to the first affected cue.
5. **Severity.** SEV1 if the failure is an overheat, the current cue is blocked, or the first blocked cue is within 120 seconds. SEV2 if a blocked cue comes later. SEV3 otherwise.
6. **Backup.** If a standby exists, is healthy, is not itself affected and is not fed by a failed item, it is suggested and the radius is recomputed as if it took over.
7. **Reasons.** Plain-language lines such as "Cue 22 BLOCKED: critical fixture PAR-1 fed by DIM-3", shown on the incident page and retained for the report.

**Worked example (DIM-3, no output, at cue 10).** The pack feeds 12 PARs, so 13 items are affected. They appear in 28 cues from cue 12 onwards. Cue 22 lists PAR-1 as critical, so it is blocked, and the other 27 are degraded. Cue 12 starts at T+22:00 and the show is at T+18:00, which gives 4:00 of warning. A blocked cue exists but is neither current nor within 120 seconds, so the result is **SEV2**.

**Why a pure function.** It is testable without a database (about one millisecond per call on the 346-item rig), it is deterministic, and the same code serves the what-if preview and incident creation, so the preview cannot disagree with the saved result.

## Incident lifecycle

Six states and one retry loop, enforced by the server so the interface cannot cheat.

```mermaid
stateDiagram-v2
  [*] --> detected
  detected --> acknowledged
  acknowledged --> mitigating
  mitigating --> mitigated
  mitigated --> resolved
  mitigated --> mitigating: workaround failed
  resolved --> reviewed
```

Every transition goes through a single map, stamps its timestamp once (returning to mitigating keeps the first time) and is appended to the timeline. Resolving requires a mitigation note or a completed runbook, and restores the equipment to a healthy state.

| Metric | Formula                           | Meaning                              |
| ------ | --------------------------------- | ------------------------------------ |
| MTTA   | mean(acknowledgedAt − detectedAt) | How fast a chief picks it up         |
| MTTM   | mean(mitigatedAt − detectedAt)    | How fast the show is safe again      |
| MTTR   | mean(resolvedAt − detectedAt)     | How fast the fault is actually fixed |

Each metric averages the incidents that reached its timestamp. An open incident contributes to MTTA or MTTM once it has them and never to MTTR, and open incidents are also listed separately on the report.

## Setup

Three commands from a fresh clone to a running show.

**Prerequisites:** Node 20.19 or newer, and MongoDB (local, or a free Atlas cluster).

```bash
git clone <this repo>
cd ShowOps
npm install
cp server/.env.example server/.env
```

| Variable        | Example                             | Used by                                    |
| --------------- | ----------------------------------- | ------------------------------------------ |
| `MONGODB_URI`   | `mongodb://127.0.0.1:27017/showops` | server                                     |
| `PORT`          | `4000`                              | server                                     |
| `CLIENT_ORIGIN` | `http://localhost:5173`             | server CORS                                |
| `VITE_API_URL`  | `http://localhost:4000/api`         | client (the default already works locally) |

## Run

```bash
npm run seed         # wipes the database, then loads both shows and one demo failure on each
npm run seed:clean   # only Neon Nights Live, no incidents (what the tests and smoke script expect)
npm run dev          # API on :4000, client on :5173
```

Open **http://localhost:5173**. Other scripts: `npm test`, `npm run smoke` (55 checks against a running server), `npm run lint`, `npm run build`.

## Demo script

If you read nothing else, do this. Each step shows a different part of the system working.

About two minutes.

1. `npm run seed:clean` (so DIM-3 is free; plain `npm run seed` already has an incident open on it) and open the dashboard: Neon Nights Live at cue 10.
2. Press **L**, choose **DIM-3**, no output. The preview shows SEV2, 28 cues affected, cue 22 blocked, impact in 4:00. Log it.
3. On the incident page: acknowledge, tick runbook steps, add a note, start mitigating. On another incident, try to move from detected straight to resolved and observe the 409.
4. Log a **FOH-CON** freeze. It is SEV1 with FOH-CON-B suggested, and the "with backup" result shows no impact.
5. Press **Space** to advance cues, resolve both incidents and open **Report**. (With a full `npm run seed` the Report is already filled in from the seeded history.)
6. Run `npm test`.

To verify the whole system by hand, follow [docs/MANUAL_TESTING.md](docs/MANUAL_TESTING.md): Git Bash commands with the expected result for each step.

## API reference

Seventeen endpoint groups, one response shape, and errors you can act on.

Responses are `{ "data": ... }` or `{ "error": { "code", "message", "details" } }`. A Postman collection is in [docs/showops.postman.json](docs/showops.postman.json) and curl examples are in [docs/API_TESTING.md](docs/API_TESTING.md).

<details>
<summary>Endpoints and error codes</summary>

| Method and path                            | Purpose                                                         |
| ------------------------------------------ | --------------------------------------------------------------- |
| `GET /api/health`                          | Server and database status (503 if the database is down)        |
| `GET, POST /api/shows`                     | List shows with open-incident counts; create a show             |
| `GET, PATCH, DELETE /api/shows/:id`        | One show                                                        |
| `PATCH /api/shows/:id/cue`                 | Move the cue pointer                                            |
| `GET, POST /api/shows/:id/equipment`       | Rig items                                                       |
| `PATCH, DELETE /api/equipment/:id`         | Edit (feeds, backup, stage position) or delete (409 if in use)  |
| `POST /api/shows/:id/cues/swap-fixture`    | Replace a fixture in the chosen cues only (422 if one lacks it) |
| `GET, POST /api/shows/:id/cues`            | Cues, with live status per cue                                  |
| `PATCH, DELETE /api/cues/:id`              | One cue                                                         |
| `POST /api/shows/:id/blast-radius/preview` | What-if analysis, writes nothing                                |
| `GET, POST /api/shows/:id/incidents`       | List incidents; log an incident                                 |
| `GET /api/incidents/:id`                   | One incident with its equipment, runbook and `liveRadius`       |
| `PATCH /api/incidents/:id/status`          | Advance the lifecycle (409 `INVALID_TRANSITION` otherwise)      |
| `POST /api/incidents/:id/timeline`         | Add a note                                                      |
| `PATCH /api/incidents/:id/runbook-step`    | Tick a runbook step (idempotent)                                |
| `GET, POST /api/runbooks`                  | Runbooks                                                        |
| `GET /api/shows/:id/report`                | MTTA / MTTM / MTTR, severities, repeat offenders                |

Error codes: `VALIDATION_ERROR`, `INVALID_ID` (400) · `NOT_FOUND` (404) · `ALREADY_FAILED`, `INVALID_TRANSITION`, `RESOLVE_PRECONDITION`, `IN_USE`, `DUPLICATE` (409) · `PAYLOAD_TOO_LARGE` (413) · `CYCLE_DETECTED`, `CROSS_SHOW_REF`, `NOT_IN_CUE`, `NOT_A_FIXTURE` (422).

</details>

## Testing

The numbers above can be trusted because the tests came first.

**209 tests in 18 suites. 94% statement coverage overall and 100% line coverage of the engine.** Each test starts from a clean in-memory database, so none depends on another.

```bash
cd server
npm test          # all suites, run in band
npm run test:cov  # with the coverage table
```

| Area                                                | Statements | Branches | Lines   |
| --------------------------------------------------- | ---------- | -------- | ------- |
| `engine/`                                           | 99%        | 92%      | 100%    |
| `services/`                                         | 95%        | 82%      | 96%     |
| `controllers/`, `routes/`, `models/`, `validators/` | 100%       | 100%     | 100%    |
| **All files**                                       | **94%**    | **85%**  | **95%** |

Coverage includes the engine against the spec's worked examples, the cycle check, the state machine and its guards, every endpoint with its error paths, the seed (including the 346-item rig and a performance guard), and the report against hand-calculated values with fixed timestamps. `npm run smoke` additionally drives a running server through 55 checks, including a complete incident from detected to resolved.

## Bugs found and fixed

Every bug here has a test that failed before the fix. Two of them were found by an AI reviewer.

Full write-ups with regression tests are in [BUGS.md](BUGS.md). Three examples:

1. **Oversized request bodies returned 500.** The body parser's "too large" error was unmapped, so a client error looked like a server crash. It now returns `413 PAYLOAD_TOO_LARGE`, covered by a test that failed first.
2. **The report omitted mitigated incidents.** All open incidents were excluded from every metric, but "mitigated" counts as open, so valid MTTA and MTTM data was discarded. The specification excludes open incidents from MTTR only. Found by Code0.
3. **Deleting a backup would have left a dangling reference.** Flagged by Code0 before the field existed. Deletion now returns `IN_USE` and names what the item is a backup for.

## AI development experience with Code0

What an AI code reviewer was good for, and where it confidently got things wrong.

Code0 was used as a reviewer rather than an author, and each of its claims was checked against the source. The complete log with screenshots is in [docs/code0/LOG.md](docs/code0/LOG.md).

**What Code0 sees in this repository:**

| Git Tree: history, phase by phase           | Code Graph: server                                     | Code Graph: client                                            |
| ------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------- |
| ![git tree](docs/code0/phase7-git-tree.png) | ![server code graph](docs/code0/phase7-code-graph.png) | ![client code graph](docs/code0/phase7-code-graph-client.png) |

The server graph shows the layering from the outside: `app.js` fans out to the routes, and the services (`incidentService`, `showService`, `equipmentService`) are the busiest nodes because every rule runs through them. The client graph is denser, centred on `App.jsx`, the shared `ui.jsx` and `lib.js`, and the `api.js` module that all server calls go through.

- **Layering confirmed, one fact invented.** The function graph matched the intended route, controller, service and engine structure. It also reported a collection named `equipments`, which does not exist (Mongoose does not pluralise "equipment"), and an engine dependency that is not in the code.
- **A read-only question prevented a bug.** Before the `backup` field was added, Code0 identified every use of `Equipment` and found the dangling-reference risk on delete. It also wrongly predicted a change in seed count and broken existing tests.
- **A planned refactor.** It extracted duplicated blast-radius loading into one helper, but also committed unrelated documentation in the same commit, which was split before pushing.
- **Report review.** It identified the open-incident filtering bug, with line references.
- **A tooling problem.** Feature naming ignored the selected model and failed with a usage error. The cause was the one-shot call starting without settings; an environment variable fixed it.

## Design decisions and trade-offs

- **Mongoose 9, not the spec's 8.** Mongoose 8 bundles a MongoDB driver with a critical advisory affecting `mongodb+srv` connections, which is what Atlas uses. Version 9 ships the patched driver. The only change needed was in the test setup (the new driver loads OS info with a dynamic import that Jest's sandbox forbids, so tests pass it in directly); the application code is unchanged.
  The choices I would defend in a code review, and what each one costs.

- **Pure engine, thin layers.** The riskiest logic is testable without a database, and the preview cannot drift from what is saved.
- **Snapshot of the radius on the incident, plus a live one.** The saved `blastRadius` is never rewritten, so the report shows what the crew saw at the time even if the rig is edited later. Open incidents also carry a `liveRadius`, computed on read from the rig as it is now, so a light plugged in after the failure still shows as affected on the Rig, Stage and Dashboard.
- **Embedded timeline.** It is always read with its incident and stays small, so no join is needed.
- **Atomic equipment claim.** Logging an incident flips the item to failed in one conditional update, so simultaneous reports produce one 201 and one 409.
- **Cycles rejected on write.** Every `feeds` change is checked by a search from the edited node and refused with the loop path (422).
- **Polling rather than sockets.** Five-second polling is simple, stateless and deployable anywhere. Push updates are the natural next step.
- **Two optional additions to the specified data model:** `Incident.blastRadius.reasons`, so the incident page can explain its result, and `Equipment.position` and `zone`, so the stage plan can show where items hang. The engine ignores both.

## Deploying

The live version runs on MongoDB Atlas (data), Render (API) and Vercel (website), all on free plans. The repo carries the configuration for each (`render.yaml`, `vercel.json`, `netlify.toml`), and [docs/DEPLOY.md](docs/DEPLOY.md) is the click-by-click guide, including a troubleshooting table.

- The free API sleeps when idle, so the first request after a quiet spell can take up to a minute. The app says so while it waits.
- Settings are forgiving on purpose: a trailing slash in `CLIENT_ORIGIN` or a missing `/api` in `VITE_API_URL` is corrected instead of breaking the site.
- Analytics are anonymous page-view counts only (Vercel's `@vercel/analytics`, the one library added beyond the spec's list). No cookies, no personal data.
- Anyone with the link can change the demo data, since there are no accounts (see below). `npm run seed` restores it.

## Known limitations

Stated plainly, because every one of them is a decision rather than an oversight.

Each is a deliberate trade-off:

- No authentication or roles: anyone can change any incident.
- A blast radius is computed for a single failure. Two open incidents are shown side by side, not combined.
- Every input is treated as required. Real rigs have partial redundancy (dual power feeds, DMX merges) beyond the single `backup` field.
- Cue timing is a fixed offset per cue. Live shows drift and the countdown does not adjust.
- The dashboard polls every 5 seconds, so it is not instantaneous across devices.
- Incidents are logged manually. There is no integration with consoles, DMX or power monitoring.
- Stage positions are typed in (or suggested from the chosen zone). There is no drag-to-place editor.
- A new show starts empty. You can build it by hand (Add equipment, Add cue), but there is no bulk import or template yet, so a full rig means a lot of form filling. The seed is the fast route for demos.
- The layout is built for desktop and tablet. Phones work (tables scroll sideways), but the Stage plan is best seen on a larger screen.

## What I'd build next

1. **Real-time updates** with Socket.IO rooms per show, so incidents and cue moves reach every screen at once.
2. **Simultaneous failures**, by taking the union of affected sets before classifying cues.
3. **Drag-to-place editing** on the stage plan.
4. **Partial redundancy**, where an input needs any one of two feeds.
5. **Roles**, so only a department chief can resolve that department's incidents.
6. **Build a show from scratch faster**: duplicate an existing show as a template, and import equipment and cues from a CSV, so a crew can set up a new tour without adding every light by hand.

---

Thanks for reading to the end. If you try one thing, run the [demo script](#demo-script): it takes two minutes and ends with a report that tells you how fast the crew saved the show.
