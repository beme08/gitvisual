/**
 * In-memory session store. GitHub App user and refresh tokens never leave the server.
 *
 * v1 limitation: this is a single-process Map. Fine for self-hosting and
 * local dev. For multi-instance production deploys, swap this file's body
 * for a Redis/KV client. The exported interface must stay the same.
 */
import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { StarredData } from "../scripts/treemap";
import type { GitHubUserToken } from "./oauth";
import { getSessionSecret } from "./config.ts";

export interface Session {
  githubToken: GitHubUserToken;
  login: string;
  createdAt: number;
  lastStarsFetchAt?: number;
  starsCache?: { data: StarredData; cachedAt: number };
}

const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const STARS_CACHE_TTL_MS = 60 * 1000;
const STARS_FETCH_INTERVAL_MS = 5 * 1000;
const COOKIE_NAME = "gitvis_session";
const STATE_COOKIE = "gitvis_oauth_state";

const sessions = new Map<string, Session>();
const pendingStates = new Map<string, { createdAt: number; codeVerifier: string }>();

export function signSessionId(sessionId: string): string {
  const h = createHmac("sha256", getSessionSecret()).update(sessionId).digest("hex");
  return `${sessionId}.${h}`;
}

export function verifySignedSessionId(signed: string): string | null {
  const idx = signed.lastIndexOf(".");
  if (idx < 1) return null;
  const id = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  const expected = createHmac("sha256", getSessionSecret()).update(id).digest("hex");
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return id;
}

export function createSession(githubToken: GitHubUserToken, login: string): string {
  const id = randomBytes(24).toString("hex");
  sessions.set(id, { githubToken, login, createdAt: Date.now() });
  pruneExpired();
  return id;
}

export function getSession(id: string): Session | null {
  const s = sessions.get(id);
  if (!s) return null;
  if (Date.now() - s.createdAt > SESSION_TTL_MS) {
    sessions.delete(id);
    return null;
  }
  return s;
}

export function destroySession(id: string): void {
  sessions.delete(id);
}

export function getCachedStars(id: string): StarredData | null {
  const session = getSession(id);
  const cached = session?.starsCache;
  if (!cached || Date.now() - cached.cachedAt > STARS_CACHE_TTL_MS) return null;
  return cached.data;
}

export function reserveStarsFetch(id: string): number {
  const session = getSession(id);
  if (!session) return STARS_FETCH_INTERVAL_MS;
  const now = Date.now();
  const elapsed = now - (session.lastStarsFetchAt ?? 0);
  if (elapsed < STARS_FETCH_INTERVAL_MS) return STARS_FETCH_INTERVAL_MS - elapsed;
  session.lastStarsFetchAt = now;
  return 0;
}

export function cacheStars(id: string, data: StarredData): void {
  const session = getSession(id);
  if (session) session.starsCache = { data, cachedAt: Date.now() };
}

function pruneExpired(): void {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.createdAt > SESSION_TTL_MS) sessions.delete(id);
  }
}

export function newOAuthRequest(): {
  state: string;
  codeChallenge: string;
} {
  const state = randomBytes(16).toString("hex");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  pendingStates.set(state, { createdAt: Date.now(), codeVerifier });
  for (const [key, pending] of pendingStates) {
    if (Date.now() - pending.createdAt > OAUTH_STATE_TTL_MS) pendingStates.delete(key);
  }
  return { state, codeChallenge };
}

export function consumeOAuthState(state: string): string | null {
  const pending = pendingStates.get(state);
  if (!pending) return null;
  pendingStates.delete(state);
  if (Date.now() - pending.createdAt > OAUTH_STATE_TTL_MS) return null;
  return pending.codeVerifier;
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
export const OAUTH_STATE_COOKIE = STATE_COOKIE;
export const SESSION_COOKIE_MAX_AGE = SESSION_TTL_MS / 1000;
export const OAUTH_STATE_COOKIE_MAX_AGE = OAUTH_STATE_TTL_MS / 1000;
