import type { APIRoute } from "astro";
import { exchangeCodeForToken } from "../../../server/oauth";
import { getOAuthCallbackUrl, useSecureCookies } from "../../../server/config";
import {
  consumeOAuthState,
  createSession,
  OAUTH_STATE_COOKIE,
  signSessionId,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_MAX_AGE,
} from "../../../server/session";

export const prerender = false;

export const GET: APIRoute = async ({ request, url, cookies, redirect }) => {
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return redirect(`/?oauth_error=${encodeURIComponent(error)}`, 302);
  }
  if (!code || !state) {
    return new Response("Missing code or state", { status: 400 });
  }

  const cookieState = cookies.get(OAUTH_STATE_COOKIE)?.value;
  cookies.delete(OAUTH_STATE_COOKIE, { path: "/" });

  const codeVerifier = cookieState === state ? consumeOAuthState(state) : null;
  if (!cookieState || cookieState !== state || !codeVerifier) {
    return new Response("Invalid OAuth state. Please try signing in again.", {
      status: 400,
    });
  }

  try {
    const callbackUrl = getOAuthCallbackUrl(request);
    const { token, login } = await exchangeCodeForToken(code, codeVerifier, callbackUrl);
    const sessionId = createSession(token, login);
    cookies.set(SESSION_COOKIE_NAME, signSessionId(sessionId), {
      httpOnly: true,
      secure: useSecureCookies(request),
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_COOKIE_MAX_AGE,
    });
    return redirect("/", 302);
  } catch (err: any) {
    console.error("[oauth callback] exchange failed:", err?.message || err);
    return new Response("Failed to complete sign-in. Check server logs.", {
      status: 502,
    });
  }
};
