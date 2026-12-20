# Deploying ShowOps (Phase 8)

Three free services, about 30 minutes the first time:

| Piece    | Service       | What it runs                 |
| -------- | ------------- | ---------------------------- |
| Database | MongoDB Atlas | the data                     |
| API      | Render        | the Express server           |
| Website  | Vercel        | the React app (static files) |

The repo already contains what each host needs: `render.yaml` (API), `vercel.json` (website and its
page-reload rule), `netlify.toml` and `client/public/_redirects` (if you prefer Netlify).

**Keep secrets out of git and chat.** The Atlas connection string is pasted only into Render's
environment settings, and into a terminal command on your own laptop (step 2).

## 0. Before you start

- [ ] The latest code is pushed to GitHub (`git status` clean, `git push` done).
- [ ] You have accounts on Atlas, Render and Vercel (sign in with GitHub on the last two).
- [ ] Optional but sensible: make the repo public now, since Vercel and Render read it from GitHub.

## 1. Atlas: the database

You may already have a cluster from development. **Use it, but give the live site its own database
name** so your local testing never touches the demo data.

1. Atlas → your cluster → **Connect → Drivers**. Copy the `mongodb+srv://...` string.
2. Put a database name before the `?`, for example `showops_live`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/showops_live?retryWrites=true&w=majority`
   If the password has symbols such as `@` or `#`, replace them with their `%` codes
   (`@` is `%40`, `#` is `%23`).
3. **Security → Network Access**: add `0.0.0.0/0` (allow from anywhere). Render's free tier has no
   fixed IP, and for a demo this is normal. The database user's password is what protects it.
4. **Security → Database Access**: the user needs "read and write to any database" (the default).

## 2. Put the demo data into the live database (once)

From the repo folder on your laptop, in Git Bash. The value is set for this one command only, so
your normal `server/.env` is untouched:

```bash
MONGODB_URI='mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/showops_live?retryWrites=true&w=majority' npm run seed
```

Expect: `Seeded: 2 shows (42 + 346 equipment, 40 + 150 cues), 7 runbooks`, then lines for the finished
incidents and the two open ones.

## 3. Render: the API

**Easiest: Blueprint.**

1. Render dashboard → **New + → Blueprint** → pick the ShowOps repo. It reads `render.yaml`.
2. It asks for two values:
   - `MONGODB_URI`: the string from step 1 (with `/showops_live`).
   - `CLIENT_ORIGIN`: type `https://placeholder.example` for now. You fix it in step 5.
3. Click **Apply**. The first build takes a few minutes.

**Or by hand** (same result): New + → Web Service → the repo, then

| Setting           | Value                                             |
| ----------------- | ------------------------------------------------- |
| Runtime           | Node                                              |
| Build command     | `npm ci --omit=dev -w server`                     |
| Start command     | `npm start -w server`                             |
| Health check path | `/api/health`                                     |
| Instance type     | Free                                              |
| Environment       | `NODE_VERSION=22`, `MONGODB_URI`, `CLIENT_ORIGIN` |

Leave **Root Directory** empty: the build command works from the repo root (the project uses npm
workspaces).

**Check it:** open `https://<your-service>.onrender.com/api/health`. You should see
`{"data":{"status":"ok","db":"connected"}}`. Open `/api/shows` and you should see both shows.

## 4. Vercel: the website

1. Vercel → **Add New → Project** → import the ShowOps repo.
2. Leave **Root Directory** as the repo root. `vercel.json` already sets the build command
   (`npm run build`), the output folder (`client/dist`) and the rule that sends every path to
   `index.html`, so deep links like `/shows/<id>/report` survive a refresh.
3. **Environment Variables**: add `VITE_API_URL` = `https://<your-service>.onrender.com/api`
   (it must end in `/api`, with no trailing slash).
4. **Deploy.** Note the URL, for example `https://showops-xyz.vercel.app`.

## 5. Tell the API which website may call it

Render → your service → **Environment** → set `CLIENT_ORIGIN` to the exact Vercel URL, with no
trailing slash (`https://showops-xyz.vercel.app`). Render redeploys by itself. If you add a custom
domain later, update this value to match.

## 6. Check the live site

Open the Vercel URL in a private window.

- [ ] The Shows page loads with both shows. The first load can take up to a minute: that is the free
      API waking from sleep, and the page says so.
- [ ] Open each show: dashboard, stage, rig, cues, report all fill in. The browser console has no
      red errors (a CORS error means `CLIENT_ORIGIN` does not match the website's address).
- [ ] Reload on `/shows/<id>/report`: it must reload, not show a 404.
- [ ] Open `/guide`: it says "Nothing to install. You are already on the live site".

**Run the 55-check smoke test against the live API.** It needs the clean one-show data, so reseed
clean first, run it, then reseed the full demo:

```bash
LIVE='mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/showops_live?retryWrites=true&w=majority'
MONGODB_URI="$LIVE" npm run seed:clean
API_URL=https://<your-service>.onrender.com/api npm run smoke     # expect: 55 passed, 0 failed
MONGODB_URI="$LIVE" npm run seed
```

## 7. Count the visits

Vercel → your project → **Analytics** → **Enable**. The site already includes Vercel's official
`@vercel/analytics` package (rendered in production builds only), so after the next deploy it counts
anonymous page views: no cookies, nothing personal. Visits appear within a minute.
Your own visits count too. Render → **Logs** also shows a `GET /api/shows` line whenever someone
opens the site.

## 8. Finish

- [ ] README: replace "Live demo: added after deployment" with the Vercel URL.
- [ ] Repo is public, and `git ls-files | grep .env` prints nothing.
- [ ] Wake the API a minute before you send the link (open `/api/health`), so the first visitor does
      not wait.
- [ ] Send the repo link and the live link to Arushi Sharma.

## If something goes wrong

| What you see                                              | Why, and the fix                                                                                             |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Site loads but shows "cannot reach the server"            | `VITE_API_URL` is wrong or missing `/api`. Fix it in Vercel and **redeploy** (it is baked in at build time). |
| Red CORS error in the console                             | `CLIENT_ORIGIN` on Render is not exactly the website's address (check `https`, no trailing slash).           |
| `/api/health` says `disconnected` or the service restarts | Atlas Network Access lacks `0.0.0.0/0`, or the password in the URI has an unescaped symbol.                  |
| Render build fails on the Node version                    | Set `NODE_VERSION=22` (Mongoose 9 needs Node 20.19 or newer).                                                |
| 404 after refreshing a page                               | The rewrite is missing: `vercel.json` must be at the repo root, and the project root must be the repo root.  |
| First request is very slow                                | Free Render services sleep after about 15 minutes. Open `/api/health` first.                                 |
| Seed command says "Missing script"                        | Run it from the repo root, not from `server/` or `client/`.                                                  |
