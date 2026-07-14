import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SESSION_SECRET = "test-session-secret-at-least-32-characters";

const {
  cacheStars,
  createSession,
  destroySession,
  getCachedStars,
  getSession,
  newOAuthRequest,
  reserveStarsFetch,
  signSessionId,
  consumeOAuthState,
  verifySignedSessionId,
} = await import("../src/server/session.ts");

function token(label) {
  return {
    accessToken: `${label}-access`,
    expiresAt: Date.now() + 60_000,
    refreshToken: `${label}-refresh`,
    refreshTokenExpiresAt: Date.now() + 120_000,
  };
}

function data(user) {
  return { user, fetchedAt: new Date().toISOString(), count: 0, repos: [] };
}

test("signed session ids reject tampering", () => {
  const sessionId = createSession(token("signed"), "signed-user");
  const signed = signSessionId(sessionId);

  assert.equal(verifySignedSessionId(signed), sessionId);
  assert.equal(verifySignedSessionId(`${signed.slice(0, -1)}0`), null);
  destroySession(sessionId);
});

test("OAuth request cookies carry a signed PKCE verifier", () => {
  const request = newOAuthRequest();
  const verifier = consumeOAuthState(request.state, request.cookieValue);

  assert.ok(verifier);
  assert.ok(verifier.length >= 43);
  assert.equal(consumeOAuthState(`${request.state}x`, request.cookieValue), null);

  const last = request.cookieValue.at(-1);
  const tampered = `${request.cookieValue.slice(0, -1)}${last === "0" ? "1" : "0"}`;
  assert.equal(consumeOAuthState(request.state, tampered), null);
});

test("star caches remain isolated between user sessions", () => {
  const aliceId = createSession(token("alice"), "alice");
  const bobId = createSession(token("bob"), "bob");

  cacheStars(aliceId, data("alice"));
  assert.equal(getCachedStars(aliceId)?.user, "alice");
  assert.equal(getCachedStars(bobId), null);

  cacheStars(bobId, data("bob"));
  assert.equal(getCachedStars(aliceId)?.user, "alice");
  assert.equal(getCachedStars(bobId)?.user, "bob");

  destroySession(aliceId);
  destroySession(bobId);
});

test("refresh throttling is scoped to one session", () => {
  const aliceId = createSession(token("alice-rate"), "alice-rate");
  const bobId = createSession(token("bob-rate"), "bob-rate");

  assert.equal(reserveStarsFetch(aliceId), 0);
  assert.ok(reserveStarsFetch(aliceId) > 0);
  assert.equal(reserveStarsFetch(bobId), 0);

  destroySession(aliceId);
  destroySession(bobId);
});

test("destroying a session removes its identity and cached data", () => {
  const sessionId = createSession(token("logout"), "logout-user");
  cacheStars(sessionId, data("logout-user"));

  destroySession(sessionId);

  assert.equal(getSession(sessionId), null);
  assert.equal(getCachedStars(sessionId), null);
});
