/**
 * In-memory session store. Maps sessionId -> { accessToken, login, createdAt }.
 *
 * v1 limitation: this is a single-process Map. Fine for self-hosting and
 * local dev. For multi-instance production deploys, swap this file's body
 * for a Redis/KV client. The exported interface must stay the same.
 */
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";

interface Session {
  accessToken: string;
  login: string;
  createdAt: number;
}

const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
const COOKIE_NAME = "gitvis_session";
const STATE_COOKIE = "gitvis_oauth_state";

const sessions = new Map<string, Session>();
const pendingStates = new Map<string, number>(); // state -> createdAt

function getSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET (>=16 chars) is required in production");
    }
    // dev fallback so `npm run dev` works out of the box
    return "dev-only-insecure-session-secret-change-me";
  }
  return s;
}

export function signSessionId(sessionId: string): string {
  const h = createHmac("sha256", getSecret()).update(sessionId).digest("hex");
  return `${sessionId}.${h}`;
}

export function verifySignedSessionId(signed: string): string | null {
  const idx = signed.lastIndexOf(".");
  if (idx < 1) return null;
  const id = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  const expected = createHmac("sha256", getSecret()).update(id).digest("hex");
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

export function createSession(accessToken: string, login: string): string {
  const id = randomBytes(24).toString("hex");
  sessions.set(id, { accessToken, login, createdAt: Date.now() });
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

function pruneExpired(): void {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.createdAt > SESSION_TTL_MS) sessions.delete(id);
  }
}

export function newOAuthState(): string {
  const state = randomBytes(16).toString("hex");
  pendingStates.set(state, Date.now());
  // 10 min TTL
  for (const [k, t] of pendingStates) {
    if (Date.now() - t > 10 * 60 * 1000) pendingStates.delete(k);
  }
  return state;
}

export function consumeOAuthState(state: string): boolean {
  const t = pendingStates.get(state);
  if (!t) return false;
  pendingStates.delete(state);
  if (Date.now() - t > 10 * 60 * 1000) return false;
  return true;
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
export const OAUTH_STATE_COOKIE = STATE_COOKIE;
export const SESSION_COOKIE_MAX_AGE = SESSION_TTL_MS / 1000;
