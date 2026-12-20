# ShowOps

**Incident management for live shows.** When equipment fails mid-performance, ShowOps computes what went down, which cues are affected and how long the crew has, then tracks the incident from detection to post-show review.

![Tests](https://img.shields.io/badge/tests-187%20passing-2ea44f) ![Coverage](https://img.shields.io/badge/coverage-96%25-2ea44f) ![Node](https://img.shields.io/badge/node-%E2%89%A520-339933) ![Stack](https://img.shields.io/badge/stack-MongoDB%20%C2%B7%20Express%20%C2%B7%20React%20%C2%B7%20Node-1f6feb)

![ShowOps dashboard with an open incident](docs/screenshots/dashboard.png)

**[Demo GIF](docs/demo.gif)** · **[Quick start](#quick-start)** · **[Manual testing guide](docs/MANUAL_TESTING.md)** · **Live demo:** added after deployment ([Phase 8](docs/ROADMAP.md))

## In plain English

_Written for readers who are not engineers._

At a concert, hundreds of lights, speakers and screens are wired together. If one important piece fails mid-show, the crew has only minutes to work out what else just stopped working and what to do. Today that happens in people's heads.

**ShowOps is a web app that does that thinking instantly.** You tell it what broke, and it shows how serious it is, which parts of the show are affected, how much time is left before it matters, and a checklist of what to try. It then records who responded and how quickly, and produces a report after the show.

**What this project demonstrates:**

- **Turning a vague real-world problem into working software**: I used the way IT teams handle outages and applied it to live events.
- **A complete product, not a demo**: a database, a server, a web interface, and a report, all working together.
- **Quality and care**: 187 automated tests check the logic, and every bug I found is written up with how it was fixed.
- **Honest use of AI tools**: an AI code reviewer helped, and I recorded where it was right and where it was wrong.
- **Clear communication**: the limitations and trade-offs are stated openly.

<details>
<summary><b>Words used below, in plain terms</b></summary>

| Term                 | What it means here                                                                     |
| -------------------- | -------------------------------------------------------------------------------------- |
| Incident             | A piece of equipment failing during a show                                             |
| Blast radius         | Everything affected by one failure, like the damage area of a blown fuse               |
| Cue                  | One moment in the show's running order, such as "lights change for the second song"    |
| Severity (SEV1-3)    | How urgent: SEV1 is act now, SEV3 is can wait                                          |
| Runbook              | A step-by-step checklist for fixing a known kind of failure                            |
| Mitigated / resolved | Mitigated: the show can carry on with a workaround. Resolved: the fault is truly fixed |
| MTTA / MTTM / MTTR   | Average time to notice, to make the show safe, and to fully fix a problem              |
| API                  | The way the web page and the server talk to each other                                 |

</details>

## Contents

[The scenario](#the-scenario) · [Features](#features) · [Quick start](#quick-start) · [Architecture](#architecture) · [Blast radius engine](#how-the-blast-radius-engine-works) · [Incident lifecycle](#incident-lifecycle) · [Setup](#setup) · [Run](#run) · [Demo script](#demo-script) · [API reference](#api-reference) · [Testing](#testing) · [Bugs found and fixed](#bugs-found-and-fixed) · [Code0](#ai-development-experience-with-code0) · [Design decisions](#design-decisions-and-trade-offs) · [Known limitations](#known-limitations) · [Roadmap](#what-id-build-next)

> **Short on time?** Read [The scenario](#the-scenario) (1 minute), run the [Demo script](#demo-script) (2 minutes), then skim [Bugs found and fixed](#bugs-found-and-fixed). That is the whole story.

## The scenario

It is cue 10 of a 40-cue show and a dimmer pack goes dark. The pack feeds twelve PAR cans. Those PARs appear in 28 of the cues still to come, and cue 22 cannot run without them. The first affected cue starts in four minutes.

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
- **Two seeded shows:** a 42-item club show for learning the system, and a 346-item arena tour with 150 cues to demonstrate the engine at scale.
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

**Stack:** MongoDB with Mongoose 8 · Express 4 · React 18 with Vite · Node 20+ · Zod 4 · React Flow · Tailwind CSS 4 · Jest 30 and Supertest with an in-memory MongoDB.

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

**Prerequisites:** Node 20 or newer, and MongoDB (local, or a free Atlas cluster).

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
npm run seed         # load Neon Nights Live (wipes the database first)
npm run seed:arena   # optional: add the 346-item arena show
npm run dev          # API on :4000, client on :5173
```

Open **http://localhost:5173**. Other scripts: `npm test`, `npm run smoke` (55 checks against a running server), `npm run lint`, `npm run build`.

## Demo script

If you read nothing else, do this. Each step shows a different part of the system working.

About two minutes.

1. `npm run seed` and open the dashboard: Neon Nights Live at cue 10.
2. Press **L**, choose **DIM-3**, no output. The preview shows SEV2, 28 cues affected, cue 22 blocked, impact in 4:00. Log it.
3. On the incident page: acknowledge, tick runbook steps, add a note, start mitigating. On another incident, try to move from detected straight to resolved and observe the 409.
4. Log a **FOH-CON** freeze. It is SEV1 with FOH-CON-B suggested, and the "with backup" result shows no impact.
5. Press **Space** to advance cues, resolve both incidents and open **Report**.
6. Run `npm test`.

To verify the whole system by hand, follow [docs/MANUAL_TESTING.md](docs/MANUAL_TESTING.md): Git Bash commands with the expected result for each step.

## API reference

Sixteen resources, one response shape, and errors you can act on.

Responses are `{ "data": ... }` or `{ "error": { "code", "message", "details" } }`. A Postman collection is in [docs/showops.postman.json](docs/showops.postman.json) and curl examples are in [docs/API_TESTING.md](docs/API_TESTING.md).

<details>
<summary>Endpoints and error codes</summary>

| Method and path                            | Purpose                                                        |
| ------------------------------------------ | -------------------------------------------------------------- |
| `GET /api/health`                          | Server and database status (503 if the database is down)       |
| `GET, POST /api/shows`                     | List shows with open-incident counts; create a show            |
| `GET, PATCH, DELETE /api/shows/:id`        | One show                                                       |
| `PATCH /api/shows/:id/cue`                 | Move the cue pointer                                           |
| `GET, POST /api/shows/:id/equipment`       | Rig items                                                      |
| `PATCH, DELETE /api/equipment/:id`         | Edit (feeds, backup, stage position) or delete (409 if in use) |
| `GET, POST /api/shows/:id/cues`            | Cues, with live status per cue                                 |
| `PATCH, DELETE /api/cues/:id`              | One cue                                                        |
| `POST /api/shows/:id/blast-radius/preview` | What-if analysis, writes nothing                               |
| `GET, POST /api/shows/:id/incidents`       | List incidents; log an incident                                |
| `GET /api/incidents/:id`                   | One incident with its equipment and runbook                    |
| `PATCH /api/incidents/:id/status`          | Advance the lifecycle (409 `INVALID_TRANSITION` otherwise)     |
| `POST /api/incidents/:id/timeline`         | Add a note                                                     |
| `PATCH /api/incidents/:id/runbook-step`    | Tick a runbook step (idempotent)                               |
| `GET, POST /api/runbooks`                  | Runbooks                                                       |
| `GET /api/shows/:id/report`                | MTTA / MTTM / MTTR, severities, repeat offenders               |

Error codes: `VALIDATION_ERROR`, `INVALID_ID` (400) · `NOT_FOUND` (404) · `ALREADY_FAILED`, `INVALID_TRANSITION`, `RESOLVE_PRECONDITION`, `IN_USE`, `DUPLICATE` (409) · `PAYLOAD_TOO_LARGE` (413) · `CYCLE_DETECTED`, `CROSS_SHOW_REF` (422).

</details>

## Testing

The numbers above can be trusted because the tests came first.

**187 tests in 14 suites. 96% statement coverage overall and 100% line coverage of the engine.** Each test starts from a clean in-memory database, so none depends on another.

```bash
cd server
npm test          # all suites, run in band
npm run test:cov  # with the coverage table
```

| Area                                                | Statements | Branches | Lines   |
| --------------------------------------------------- | ---------- | -------- | ------- |
| `engine/`                                           | 99%        | 92%      | 100%    |
| `services/`                                         | 95%        | 81%      | 96%     |
| `controllers/`, `routes/`, `models/`, `validators/` | 100%       | 100%     | 100%    |
| **All files**                                       | **96%**    | **85%**  | **96%** |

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

The choices I would defend in a code review, and what each one costs.

- **Pure engine, thin layers.** The riskiest logic is testable without a database, and the preview cannot drift from what is saved.
- **Snapshot of the radius on the incident.** The report shows what the crew saw at the time, even if the rig is edited later.
- **Embedded timeline.** It is always read with its incident and stays small, so no join is needed.
- **Atomic equipment claim.** Logging an incident flips the item to failed in one conditional update, so simultaneous reports produce one 201 and one 409.
- **Cycles rejected on write.** Every `feeds` change is checked by a search from the edited node and refused with the loop path (422).
- **Polling rather than sockets.** Five-second polling is simple, stateless and deployable anywhere. Push updates are the natural next step.
- **Two optional additions to the specified data model:** `Incident.blastRadius.reasons`, so the incident page can explain its result, and `Equipment.position` and `zone`, so the stage plan can show where items hang. The engine ignores both.

## Known limitations

Stated plainly, because every one of them is a decision rather than an oversight.

Each is a deliberate trade-off:

- No authentication or roles: anyone can change any incident.
- A blast radius is computed for a single failure. Two open incidents are shown side by side, not combined.
- Every input is treated as required. Real rigs have partial redundancy (dual power feeds, DMX merges) beyond the single `backup` field.
- Cue timing is a fixed offset per cue. Live shows drift and the countdown does not adjust.
- The dashboard polls every 5 seconds, so it is not instantaneous across devices.
- Incidents are logged manually. There is no integration with consoles, DMX or power monitoring.
- Stage positions come from the seed or the API. There is no drag-to-place editor.
- The layout targets desktop screens and does not collapse to a phone.

## What I'd build next

1. **Real-time updates** with Socket.IO rooms per show, so incidents and cue moves reach every screen at once.
2. **Simultaneous failures**, by taking the union of affected sets before classifying cues.
3. **Drag-to-place editing** on the stage plan.
4. **Partial redundancy**, where an input needs any one of two feeds.
5. **Roles**, so only a department chief can resolve that department's incidents.

---

Thanks for reading to the end. If you try one thing, run the [demo script](#demo-script): it takes two minutes and ends with a report that tells you how fast the crew saved the show.
