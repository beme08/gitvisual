type RuntimeProcess = {
  env?: Record<string, string | undefined>;
};

const DEV_SESSION_SECRET = "dev-only-insecure-session-secret-change-me";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function runtimeEnv(): Record<string, string | undefined> {
  return (globalThis as typeof globalThis & { process?: RuntimeProcess }).process?.env ?? {};
}

function normalizeOrigin(value: string): string {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("APP_ORIGIN must contain only scheme, host, and optional port");
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname))) {
    throw new Error("APP_ORIGIN must use HTTPS outside localhost");
  }
  return url.origin;
}

export function isProduction(): boolean {
  return runtimeEnv().NODE_ENV === "production";
}

export function getAppOrigin(request?: Request): string {
  const configured = runtimeEnv().APP_ORIGIN?.trim();
  if (configured) return normalizeOrigin(configured);
  if (isProduction()) {
    throw new Error("APP_ORIGIN is required in production");
  }
  return request ? new URL(request.url).origin : "http://localhost:4321";
}

export function getOAuthCallbackUrl(request?: Request): string {
  return `${getAppOrigin(request)}/api/auth/callback`;
}

export function useSecureCookies(request?: Request): boolean {
  return getAppOrigin(request).startsWith("https://");
}

export function getGitHubAppClientId(): string {
  const value = runtimeEnv().GITHUB_APP_CLIENT_ID?.trim();
  if (!value) throw new Error("GITHUB_APP_CLIENT_ID is not set");
  return value;
}

export function getGitHubAppClientSecret(): string {
  const value = runtimeEnv().GITHUB_APP_CLIENT_SECRET?.trim();
  if (!value) throw new Error("GITHUB_APP_CLIENT_SECRET is not set");
  return value;
}

export function getSessionSecret(): string {
  const value = runtimeEnv().SESSION_SECRET;
  if (value && value.length >= 32) return value;
  if (isProduction()) {
    throw new Error("SESSION_SECRET (at least 32 characters) is required in production");
  }
  return DEV_SESSION_SECRET;
}

export function readinessStatus(): {
  ok: boolean;
  checks: Record<"appOrigin" | "githubAppClientId" | "githubAppClientSecret" | "sessionSecret", boolean>;
} {
  const env = runtimeEnv();
  let appOrigin = false;
  try {
    getAppOrigin();
    appOrigin = true;
  } catch {
    appOrigin = false;
  }
  const checks = {
    appOrigin,
    githubAppClientId: Boolean(env.GITHUB_APP_CLIENT_ID?.trim()),
    githubAppClientSecret: Boolean(env.GITHUB_APP_CLIENT_SECRET?.trim()),
    sessionSecret: Boolean(env.SESSION_SECRET && env.SESSION_SECRET.length >= 32),
  };
  return { ok: Object.values(checks).every(Boolean), checks };
}
