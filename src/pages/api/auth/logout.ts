import type { APIRoute } from "astro";
import {
  destroySession,
  SESSION_COOKIE_NAME,
  verifySignedSessionId,
} from "../../../server/session";

export const prerender = false;

export const GET: APIRoute = async ({ cookies, redirect }) => {
  const signed = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (signed) {
    const id = verifySignedSessionId(signed);
    if (id) destroySession(id);
    cookies.delete(SESSION_COOKIE_NAME, { path: "/" });
  }
  return redirect("/", 302);
};
