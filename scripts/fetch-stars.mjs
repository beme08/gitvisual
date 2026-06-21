#!/usr/bin/env node
/**
 * Fetch a GitHub user's starred repositories and write them to a JSON file
 * that the dashboard can consume directly.
 *
 * Usage:
 *   node scripts/fetch-stars.mjs <username> [outFile]
 *   GITHUB_TOKEN=xxx node scripts/fetch-stars.mjs beme08
 *
 * Output schema (src/data/stars-<username>.json):
 *   {
 *     "user": "beme08",
 *     "fetchedAt": "2026-06-21T22:00:00.000Z",
 *     "count": 123,
 *     "repos": [
 *       {
 *         "name": "repo",
 *         "full_name": "owner/repo",
 *         "description": "...",
 *         "language": "TypeScript",
 *         "topics": ["cli", "tooling"],
 *         "stargazers_count": 1234,
 *         "html_url": "https://github.com/owner/repo",
 *         "starred_at": "2024-01-15T10:00:00Z"
 *       }
 *     ]
 *   }
 */

import { Octokit } from "@octokit/rest";
import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const args = process.argv.slice(2);
let tokenIdx = args.indexOf("--token");
if (tokenIdx !== -1) {
  const t = args[tokenIdx + 1];
  if (t) {
    console.warn(
      "[fetch-stars] --token on the CLI is visible in shell history and CI logs. " +
        "Prefer GITHUB_TOKEN env var."
    );
    process.env.GITHUB_TOKEN = t;
  }
  args.splice(tokenIdx, 2);
}

const [username, outFileArg] = args;
if (!username) {
  console.error("Usage: node scripts/fetch-stars.mjs <username> [outFile]");
  process.exit(1);
}

const outFile =
  outFileArg || new URL(`../src/data/stars-${username}.json`, import.meta.url).pathname;

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN || undefined,
  userAgent: "gitvis",
});

const PER_PAGE = 100;
const repos = [];
let page = 1;
let total = 0;

console.log(`[fetch-stars] Fetching stars for "${username}" -> ${outFile}`);

while (true) {
  let res;
  try {
    res = await octokit.activity.listReposStarredByUser({
      username,
      per_page: PER_PAGE,
      page,
      headers: { accept: "application/vnd.github+json" },
    });
  } catch (err) {
    if (err.status === 403 && err.headers?.["retry-after"]) {
      const wait = Number(err.headers["retry-after"]) || 60;
      console.warn(`[fetch-stars] Rate limited. Sleeping ${wait}s...`);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (err.status === 401) {
      console.error(
        "[fetch-stars] 401 Unauthorized. For private stars or higher rate limits, " +
          "set GITHUB_TOKEN in your environment."
      );
      process.exit(1);
    }
    if (err.status === 404) {
      console.error(`[fetch-stars] User "${username}" not found.`);
      process.exit(1);
    }
    throw err;
  }

  for (const r of res.data) {
    repos.push({
      name: r.name,
      full_name: r.full_name,
      description: r.description,
      language: r.language,
      topics: r.topics || [],
      stargazers_count: r.stargazers_count,
      html_url: r.html_url,
      starred_at: r.starred_at ?? null,
    });
  }

  total += res.data.length;
  console.log(`[fetch-stars] page ${page}: +${res.data.length} (total ${total})`);

  if (res.data.length < PER_PAGE) break;
  page += 1;
  if (page > 100) {
    console.warn("[fetch-stars] Hit 100-page safety cap. Re-run to continue.");
    break;
  }
}

const out = {
  user: username,
  fetchedAt: new Date().toISOString(),
  count: repos.length,
  repos,
};

await mkdir(dirname(outFile), { recursive: true });
await writeFile(outFile, JSON.stringify(out, null, 2) + "\n", "utf8");
console.log(`[fetch-stars] Wrote ${repos.length} repos to ${outFile}`);
