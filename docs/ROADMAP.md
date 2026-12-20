# ShowOps build roadmap

Phases 0–7 follow the build spec. Phase 8 (deploy) was added on top of it.
Each phase ends with a commit on `main` so Code0's index stays current.

| Phase                   | Status | Done when                                                                        |
| ----------------------- | ------ | -------------------------------------------------------------------------------- |
| 0. Setup                | Done   | Monorepo, root scripts, ESLint + Prettier                                        |
| 1. Foundations          | Done   | `/api/health` returns DB status, health test green                               |
| 2. Seed + engine        | Done   | Worked examples 1, 3, 4, 5, 6 green                                              |
| 3. APIs + state machine | Done   | Lifecycle works through Supertest                                                |
| 4. Backup feature       | Done   | FOH-CON example shows backup (adds `backup` to Equipment)                        |
| 4b. Arena-scale show    | Done   | Second seed show (~300 items, 150 cues) and a performance test                   |
| 5. Frontend             | Done   | Demo script runs in the browser                                                  |
| 6. Report + metrics     | Done   | Report matches hand calculation (fixed-time tests)                               |
| 7. Test, explain, ship  | Done   | README, BUGS.md, manual testing guide, in-app Guide, demo GIF, Code0 screenshots |
| 8. Deploy               |        | Public demo URL works from a fresh browser                                       |

## Deviations from the spec's data model

Both are additive and optional, so the spec's examples and tests are unaffected. Mention them in the README.

- `Incident.blastRadius.reasons[]`: the engine's plain-language lines are kept in the incident snapshot, so the incident page and report show what the crew saw.
- `liveRadius` on open incidents (not stored): the same engine run on the rig as it is now, computed when an incident is read. The saved `blastRadius` stays a frozen snapshot, as the spec says.
- `Equipment.position { x, y }` and `Equipment.zone`: where an item sits on the stage plan (x 0-100 across, y 0-100 from the back wall to FOH) and what it hangs on ("Truss 2", "FOH"). Both default to `null`. They feed the Stage plan page only; the blast-radius engine ignores them.

## Phase 8 — Deploy

Target (all have free tiers): **MongoDB Atlas** (database) · **Render** web service (API) ·
**Vercel** or **Netlify** (static React build).

Steps:

1. Atlas: create an M0 cluster, a database user, and allow Render's outbound IPs
   (or 0.0.0.0/0 for the demo). Copy the `mongodb+srv://` URI.
2. Render: root directory `server`, build `npm install`, start `npm start`,
   health check path `/api/health`. Env vars: `MONGODB_URI`, `CLIENT_ORIGIN`
   (the client's production URL). `PORT` is provided by Render.
3. Run the seed once against Atlas: `MONGODB_URI=<atlas uri> npm run seed`.
4. Client: build `npm run build`, output `dist`, env `VITE_API_URL=<render url>/api`. The SPA rewrite is already in place (`client/vercel.json` for Vercel, `client/public/_redirects` for Netlify).
   Add an SPA rewrite (all paths → `/index.html`) so React Router deep links work.
5. Smoke test: run the demo script against the live URLs; add the link to the README.

Already in place for this:

- `PORT`, `MONGODB_URI` and `CLIENT_ORIGIN` come from the environment (`server/.env.example`).
- `app.js`/`server.js` split; `npm start` runs plain `node`, no nodemon.
- `/api/health` pings the DB and returns 503 when it is down, so a platform health
  check sees a real failure.

Open items to settle before deploying:

- **Mongoose / MongoDB driver advisory.** Mongoose 8 (the spec's version) pins
  `mongodb ~6.20`, which has a critical advisory on `mongodb+srv` SRV validation,
  fixed only in driver 7.8+ (Mongoose 9). Atlas uses `mongodb+srv`, so upgrade to
  Mongoose 9 before this phase, rerun the tests, and note the deviation in the README.
- Render's free tier sleeps when idle: the first request can take ~30 s. Mention it
  in the README, or ping `/api/health` before a demo.
- Add `app.set('trust proxy', 1)` if anything later relies on the client IP.
