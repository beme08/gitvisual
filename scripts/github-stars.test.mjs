import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { fetchUserStarsWithToken } from "../src/server/oauth.ts";

const originalFetch = globalThis.fetch;

after(() => {
  globalThis.fetch = originalFetch;
});

beforeEach(() => {
  globalThis.fetch = originalFetch;
});

function repo(owner, index) {
  return {
    name: `repo-${index}`,
    full_name: `${owner}/repo-${index}`,
    description: `${owner} repository ${index}`,
    language: index % 2 ? "TypeScript" : "Python",
    topics: [owner, "test"],
    stargazers_count: index + 1,
    html_url: `https://github.com/${owner}/repo-${index}`,
  };
}

test("keeps public star results isolated by requested identity", async () => {
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input);
    requests.push({ url, authorization: init.headers.authorization });
    const owner = url.pathname.split("/")[2];
    return Response.json([repo(owner, 1)]);
  };

  const alice = await fetchUserStarsWithToken("alice-token", "alice");
  const bob = await fetchUserStarsWithToken("bob-token", "bob");

  assert.equal(alice.user, "alice");
  assert.equal(alice.repos[0].full_name, "alice/repo-1");
  assert.equal(bob.user, "bob");
  assert.equal(bob.repos[0].full_name, "bob/repo-1");
  assert.deepEqual(
    requests.map(({ url, authorization }) => [url.pathname, authorization]),
    [
      ["/users/alice/starred", "Bearer alice-token"],
      ["/users/bob/starred", "Bearer bob-token"],
    ],
  );
});

test("loads every page when a user has more than 100 stars", async () => {
  const pages = [];
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    const page = Number(url.searchParams.get("page"));
    pages.push(page);
    const data = page === 1
      ? Array.from({ length: 100 }, (_, index) => repo("many", index))
      : [repo("many", 100)];
    return Response.json(data);
  };

  const result = await fetchUserStarsWithToken("token", "many");

  assert.equal(result.count, 101);
  assert.equal(result.repos.length, 101);
  assert.deepEqual(pages, [1, 2]);
});

test("retries an empty result without authorization and returns a valid empty dataset", async () => {
  const authorizationHeaders = [];
  globalThis.fetch = async (_input, init = {}) => {
    authorizationHeaders.push(init.headers.authorization ?? null);
    return Response.json([]);
  };

  const result = await fetchUserStarsWithToken("token", "empty-user");

  assert.equal(result.user, "empty-user");
  assert.equal(result.count, 0);
  assert.deepEqual(result.repos, []);
  assert.deepEqual(authorizationHeaders, ["Bearer token", null]);
});

test("preserves GitHub API status codes for route-level error handling", async () => {
  globalThis.fetch = async () => new Response("forbidden", { status: 403 });

  await assert.rejects(
    fetchUserStarsWithToken("token", "rate-limited"),
    (error) => error.status === 403,
  );
});
