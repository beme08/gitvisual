import type { APIRoute } from "astro";
import { readinessStatus } from "../../../server/config";

export const prerender = false;

export const GET: APIRoute = async () => {
  const readiness = readinessStatus();
  return new Response(
    JSON.stringify({
      ok: readiness.ok,
      service: "gitvis",
      checks: readiness.checks,
    }),
    {
      status: readiness.ok ? 200 : 503,
      headers: { "content-type": "application/json" },
    }
  );
};
