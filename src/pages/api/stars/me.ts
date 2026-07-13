import type { APIRoute } from "astro";
import {
  fetchUserStarsWithToken,
  refreshUserTokenIfNeeded,
} from "../../../server/oauth";
import {
  cacheStars,
  destroySession,
  getCachedStars,
  getSession,
  reserveStarsFetch,
  SESSION_COOKIE_NAME,
  verifySignedSessionId,
} from "../../../server/session";

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  const signed = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!signed) {
    return new Response("Not signed in. Click 'Sign in with GitHub' first.", {
      status: 401,
    });
  }
  const id = verifySignedSessionId(signed);
  const session = id ? getSession(id) : null;
  if (!id || !session) {
    return new Response("Session expired. Please sign in again.", { status: 401 });
  }

  const cached = getCachedStars(id);
  if (cached) {
    return new Response(JSON.stringify(cached), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "x-gitvis-cache": "hit",
      },
    });
  }

  const retryAfterMs = reserveStarsFetch(id);
  if (retryAfterMs > 0) {
    return new Response("Please wait before refreshing your stars again.", {
      status: 429,
      headers: { "retry-after": String(Math.ceil(retryAfterMs / 1000)) },
    });
  }

  try {
    session.githubToken = await refreshUserTokenIfNeeded(session.githubToken);
    const data = await fetchUserStarsWithToken(
      session.githubToken.accessToken,
      session.login,
    );
    data.user = session.login;
    cacheStars(id, data);
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "x-gitvis-cache": "miss",
      },
    });
  } catch (err: any) {
    if (err?.status === 401) {
      destroySession(id);
      cookies.delete(SESSION_COOKIE_NAME, { path: "/" });
      return new Response("GitHub authorization expired or was revoked. Please sign in again.", {
        status: 401,
      });
    }
    if (err?.status === 403 || err?.status === 429) {
      return new Response("GitHub API rate limit hit. Try again in a few minutes.", {
        status: 429,
      });
    }
    console.error("[stars/me] error:", err);
    return new Response("Failed to fetch stars from GitHub.", { status: 502 });
  }
};
