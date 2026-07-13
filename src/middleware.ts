import { defineMiddleware } from "astro:middleware";
import { useSecureCookies } from "./server/config";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "img-src 'self' data:",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
].join("; ");

export const onRequest = defineMiddleware(async ({ request }, next) => {
  const response = await next();
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  headers.set("Permissions-Policy", "camera=(), geolocation=(), microphone=()");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  let secureOrigin = false;
  try {
    secureOrigin = useSecureCookies(request);
  } catch {
    // Readiness must still be reachable when production configuration is incomplete.
  }
  if (secureOrigin) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  const path = new URL(request.url).pathname;
  if (path.startsWith("/api/auth/") || path === "/api/stars/me" || path.startsWith("/api/health/")) {
    headers.set("Cache-Control", "no-store");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
