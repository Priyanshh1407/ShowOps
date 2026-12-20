# ShowOps build roadmap

Phases 0–7 follow the build spec. Phase 8 (deploy) was added on top of it.
Each phase ends with a commit on `main` so Code0's index stays current.

| Phase                   | Status | Done when                                                                          |
| ----------------------- | ------ | ---------------------------------------------------------------------------------- |
| 0. Setup                | Done   | Monorepo, root scripts, ESLint + Prettier                                          |
| 1. Foundations          | Done   | `/api/health` returns DB status, health test green                                 |
| 2. Seed + engine        | Done   | Worked examples 1, 3, 4, 5, 6 green                                                |
| 3. APIs + state machine | Done   | Lifecycle works through Supertest                                                  |
| 4. Backup feature       | Done   | FOH-CON example shows backup (adds `backup` to Equipment)                          |
| 4b. Arena-scale show    | Done   | Second seed show (~300 items, 150 cues) and a performance test                     |
| 5. Frontend             | Done   | Demo script runs in the browser                                                    |
| 6. Report + metrics     | Done   | Report matches hand calculation (fixed-time tests)                                 |
| 7. Test, explain, ship  | Done   | README, BUGS.md, manual testing guide, in-app Guide, demo GIF, Code0 screenshots   |
| 8. Deploy               | Ready  | Code done and rehearsed; accounts and URLs are the only steps left (see DEPLOY.md) |

## Deviations from the spec's data model

Both are additive and optional, so the spec's examples and tests are unaffected. Mention them in the README.

- `Incident.blastRadius.reasons[]`: the engine's plain-language lines are kept in the incident snapshot, so the incident page and report show what the crew saw.
- `liveRadius` on open incidents (not stored): the same engine run on the rig as it is now, computed when an incident is read. The saved `blastRadius` stays a frozen snapshot, as the spec says.
- `Equipment.position { x, y }` and `Equipment.zone`: where an item sits on the stage plan (x 0-100 across, y 0-100 from the back wall to FOH) and what it hangs on ("Truss 2", "FOH"). Both default to `null`. They feed the Stage plan page only; the blast-radius engine ignores them.

## Phase 8 — Deploy

The full step-by-step is [DEPLOY.md](DEPLOY.md). Summary: **MongoDB Atlas** (database) · **Render** web
service (API) · **Vercel** (website), all free.

Done in the repo:

- Mongoose upgraded 8 → 9 (driver 7.9, which fixes the `mongodb+srv` advisory); all tests green. The test
  setup passes `runtimeAdapters: { os }` because driver 7 loads OS info with a dynamic `import()`, which
  Jest's sandbox forbids.
- `engines.node` is `>=20.19` (Mongoose 9's requirement); Render gets `NODE_VERSION=22`.
- Host configs at the repo root: `render.yaml`, `vercel.json` (build, output folder, SPA rewrite),
  `netlify.toml` plus `client/public/_redirects`.
- Typo-proofing: `CLIENT_ORIGIN` tolerates a trailing slash, spaces and a comma-separated list;
  `VITE_API_URL` gets `/api` appended if missing; the DB connection waits 15 s before giving up.
- Anonymous visit counting through Vercel Web Analytics: the official `@vercel/analytics` package, rendered in production builds only (the one dependency added beyond the spec's list).
- Rehearsed locally in production mode with Render's exact build and start commands, a production client
  build, and cross-origin POST, PATCH and DELETE from the browser.

Left for the owner (needs accounts and secrets): create the Atlas user and network rule, create the Render
and Vercel projects, set the three environment variables, seed once, run the smoke test against the live
URL, and put the link in the README.

Notes:

- Render's free tier sleeps when idle: the first request can take about a minute.
- Atlas M0 clusters pause after long inactivity (about 60 days). Resume from the Atlas dashboard.
- There are no accounts, so anyone with the link can edit the demo data. `npm run seed` restores it.
- `react-router-dom` 6 has advisories fixed only in 7.x (open redirect, slow matching). Not reachable in
  this plain client-side app, and left as is to stay on the spec's version.
