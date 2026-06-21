import type { APIRoute } from "astro";
import { fetchUserStarsWithToken } from "../../../server/oauth";
import {
  getSession,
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
  if (!session) {
    return new Response("Session expired. Please sign in again.", { status: 401 });
  }
  try {
    const data = await fetchUserStarsWithToken(session.accessToken);
    data.user = session.login;
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": "private, max-age=60",
      },
    });
  } catch (err: any) {
    if (err?.status === 403 || err?.status === 429) {
      return new Response("GitHub API rate limit hit. Try again in a few minutes.", {
        status: 429,
      });
    }
    console.error("[stars/me] error:", err);
    return new Response("Failed to fetch stars from GitHub.", { status: 502 });
  }
};
