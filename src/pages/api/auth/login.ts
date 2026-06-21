import type { APIRoute } from "astro";
import { githubAuthorizeUrl, oauthConfigured } from "../../../server/oauth";
import {
  newOAuthState,
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE_MAX_AGE,
} from "../../../server/session";

export const prerender = false;

function callbackUrl(request: Request): string {
  const u = new URL(request.url);
  return `${u.origin}/api/auth/callback`;
}

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  if (!oauthConfigured()) {
    return new Response(
      "OAuth is not configured. Set OAUTH_CLIENT_ID and OAUTH_CLIENT_SECRET in your environment, then restart the server. See README.md for details.",
      { status: 503, headers: { "content-type": "text/plain" } }
    );
  }
  const state = newOAuthState();
  cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
  return redirect(githubAuthorizeUrl(state, callbackUrl(request)), 302);
};
