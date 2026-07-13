# Contributing

Thanks for your interest in making GitVisual better. This document covers the basics.

## Development setup

```bash
git clone https://github.com/beme08/gitvisual
cd gitvisual
npm ci
npm run dev
```

You'll be able to see the committed demo dataset at <http://localhost:4321> with no further setup.

To work on GitHub authorization, copy `.env.example` to `.env`, register a GitHub App using [the documented settings](docs/github-app-registration.md), and fill in the values.

## Project structure

```
src/
  components/       Astro + TS components
    StarsTreemap.astro
  layouts/          Page shells
    Layout.astro
  pages/
    index.astro     Landing page
    api/            Server endpoints (OAuth + data)
  scripts/          Browser-side TS
    treemap.ts
  server/           Server-only modules (never bundled to the browser)
    oauth.ts
    session.ts
  data/             Committed stars JSON (the demo dataset)
  styles/
scripts/
  fetch-stars.mjs   CLI to refresh the committed dataset
```

## Conventions

- TypeScript everywhere
- No CSS frameworks — keep styles in the component or in `src/styles/global.css`
- No new dependencies without discussion in the issue first
- Public API of `src/server/session.ts` is the contract for session storage — changes there are breaking

## Pull requests

1. Open an issue first for non-trivial changes so we can agree on direction
2. Keep PRs small and focused
3. Run `npm run check` locally; it builds the production server and runs the offline smoke suite
4. Use the PR template

## Reporting bugs

Use the bug report template. Include your Node version, OS, and (if relevant) a screenshot.

## Feature requests

Use the feature request template. Describe the problem, not just the solution.

## Code of conduct

See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
