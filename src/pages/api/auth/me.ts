import type { APIRoute } from "astro";
import {
  getSession,
  SESSION_COOKIE_NAME,
  verifySignedSessionId,
} from "../../../server/session";

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  const signed = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!signed) {
    return new Response(JSON.stringify({ user: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  const id = verifySignedSessionId(signed);
  const session = id ? getSession(id) : null;
  return new Response(
    JSON.stringify({ user: session?.login ?? null }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
};
