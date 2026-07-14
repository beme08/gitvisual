import type { APIRoute } from "astro";
import { githubAuthorizeUrl, oauthConfigured } from "../../../server/oauth";
import { getOAuthCallbackUrl, useSecureCookies } from "../../../server/config";
import {
  newOAuthRequest,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_COOKIE_MAX_AGE,
} from "../../../server/session";

export const prerender = false;

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  if (!oauthConfigured()) {
    return new Response(
      "GitHub App authorization is not configured. Set GITHUB_APP_CLIENT_ID and GITHUB_APP_CLIENT_SECRET, then restart the server. See README.md for details.",
      { status: 503, headers: { "content-type": "text/plain" } }
    );
  }
  const { state, codeChallenge, cookieValue } = newOAuthRequest();
  cookies.set(OAUTH_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: useSecureCookies(request),
    sameSite: "lax",
    path: "/",
    maxAge: OAUTH_STATE_COOKIE_MAX_AGE,
  });
  return redirect(
    githubAuthorizeUrl(state, codeChallenge, getOAuthCallbackUrl(request)),
    302
  );
};
