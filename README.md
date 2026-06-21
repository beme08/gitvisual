# gitvis

> An interactive treemap of your GitHub starred repositories — finally see what you've been saving.

![demo](docs/demo.png)
<!-- TODO: add a real screenshot before going public -->

## What it does

- Renders your starred repos as a treemap sized by stargazer count (log-scaled so megarepos don't dominate), colored by language
- Filter by language and topic, search by name/description/topic
- Click any tile to open the repo on GitHub
- Ships with a committed demo dataset so the page works on a fresh clone with **zero setup**
- Optional "Sign in with GitHub" lets any visitor load *their own* stars via OAuth — no tokens ever touch the browser or localStorage

## Quick start (just want to see the demo)

```bash
npm install
npm run dev
```

Open <http://localhost:4321>. The committed `src/data/stars-beme08.json` is what you'll see.

## Use your own stars as the demo

```bash
# 1. Create a token at https://github.com/settings/tokens (no scopes needed for public stars)
export GITHUB_TOKEN=ghp_xxx
# 2. Fetch your stars
npm run fetch:stars -- your-username
# 3. Edit src/pages/index.astro to point at your new file, or replace stars-beme08.json
```

## "Sign in with GitHub" (optional)

Without this, the demo works fine for any visitor — the committed data is shown. With this, visitors can click **Sign in with GitHub** to load their own stars.

### Setup (one-time per self-hoster)

1. Register an OAuth App at <https://github.com/settings/developers>
   - **Application name**: anything (e.g. `gitvis (local)`)
   - **Homepage URL**: `http://localhost:4321` (or your deployed URL)
   - **Authorization callback URL**: `http://localhost:4321/api/auth/callback` (must match exactly)
2. Copy `.env.example` to `.env` and fill in:
   - `OAUTH_CLIENT_ID` — from the OAuth App page
   - `OAUTH_CLIENT_SECRET` — from the OAuth App page
   - `SESSION_SECRET` — generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
3. Restart `npm run dev`

The OAuth flow requests **only** the `read:user` scope. We never see your private repos, never write anything, and the access token stays on the server. See [SECURITY.md](SECURITY.md) for the full threat model.

To revoke access, go to <https://github.com/settings/applications>.

## Self-hosting

The app runs as a Node server. Build and run:

```bash
npm run build
node ./dist/server/entry.mjs
```

The Node adapter means it works on Vercel, Netlify, Cloudflare Pages (with a Node-compatible runtime), Render, Fly, Railway, or any VPS.

For multi-instance production deploys, replace the in-memory session store in `src/server/session.ts` with Redis or a KV client — the exported interface is the only contract the rest of the app depends on.

## Tech

- [Astro](https://astro.build) (server output, Node adapter)
- [D3](https://d3js.org) (`d3-hierarchy` for the treemap, `d3-scale` for sizing/coloring)
- [Octokit](https://github.com/octokit) for the OAuth flow and data fetch
- No CSS framework, no React, no UI library — just SVG and a single CSS file

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues and PRs welcome.

## License

MIT — see [LICENSE](LICENSE).
