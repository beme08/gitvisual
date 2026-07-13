/**
 * GitHub App user-authorization helpers. Tokens remain server-side and are never logged.
 */
import type { StarredData } from "../scripts/treemap";
import {
  getGitHubAppClientId,
  getGitHubAppClientSecret,
  readinessStatus,
} from "./config.ts";

const GITHUB_API_VERSION = "2026-03-10";
const TOKEN_REFRESH_WINDOW_MS = 60 * 1000;

export interface GitHubUserToken {
  accessToken: string;
  expiresAt: number;
  refreshToken: string;
  refreshTokenExpiresAt: number;
}

interface GitHubTokenPayload {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  error?: string;
  error_description?: string;
}

function githubApiHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": "gitvis",
    "x-github-api-version": GITHUB_API_VERSION,
  };
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  return headers;
}

function parseExpiringToken(payload: GitHubTokenPayload): GitHubUserToken {
  if (
    !payload.access_token ||
    !payload.refresh_token ||
    !payload.expires_in ||
    !payload.refresh_token_expires_in
  ) {
    throw new Error(
      "GitHub App must have user-to-server token expiration enabled"
    );
  }
  const now = Date.now();
  return {
    accessToken: payload.access_token,
    expiresAt: now + payload.expires_in * 1000,
    refreshToken: payload.refresh_token,
    refreshTokenExpiresAt: now + payload.refresh_token_expires_in * 1000,
  };
}

async function requestToken(body: URLSearchParams): Promise<GitHubUserToken> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "gitvis",
    },
    body,
  });
  const payload = (await response.json()) as GitHubTokenPayload;
  if (!response.ok || payload.error) {
    throw new Error(
      `GitHub token request failed: ${payload.error_description || payload.error || response.status}`
    );
  }
  return parseExpiringToken(payload);
}

export function githubAuthorizeUrl(
  state: string,
  codeChallenge: string,
  redirectUri: string
): string {
  const u = new URL("https://github.com/login/oauth/authorize");
  u.searchParams.set("client_id", getGitHubAppClientId());
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", codeChallenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("allow_signup", "true");
  return u.toString();
}

export async function exchangeCodeForToken(
  code: string,
  codeVerifier: string,
  redirectUri: string,
): Promise<{ token: GitHubUserToken; login: string }> {
  const token = await requestToken(
    new URLSearchParams({
      client_id: getGitHubAppClientId(),
      client_secret: getGitHubAppClientSecret(),
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    })
  );

  const userRes = await fetch("https://api.github.com/user", {
    headers: githubApiHeaders(token.accessToken),
  });
  if (!userRes.ok) {
    throw new Error(`GitHub /user returned ${userRes.status}`);
  }
  const user = (await userRes.json()) as { login: string };
  return { token, login: user.login };
}

export async function refreshUserTokenIfNeeded(
  token: GitHubUserToken
): Promise<GitHubUserToken> {
  if (token.expiresAt - Date.now() > TOKEN_REFRESH_WINDOW_MS) return token;
  if (token.refreshTokenExpiresAt <= Date.now()) {
    const error: any = new Error("GitHub App refresh token expired; sign in again");
    error.status = 401;
    throw error;
  }
  try {
    return await requestToken(
      new URLSearchParams({
        client_id: getGitHubAppClientId(),
        client_secret: getGitHubAppClientSecret(),
        grant_type: "refresh_token",
        refresh_token: token.refreshToken,
      })
    );
  } catch {
    const error: any = new Error("GitHub App token refresh failed; sign in again");
    error.status = 401;
    throw error;
  }
}

async function fetchStarredPages(
  accessToken: string | undefined,
  endpoint: string,
): Promise<StarredData["repos"]> {
  const out: StarredData["repos"] = [];
  let page = 1;
  const PER_PAGE = 100;
  while (true) {
    const r = await fetch(
      `https://api.github.com${endpoint}?per_page=${PER_PAGE}&page=${page}`,
      {
        headers: githubApiHeaders(accessToken),
      }
    );
    if (!r.ok) {
      const err: any = new Error(`GitHub ${endpoint} returned ${r.status}`);
      err.status = r.status;
      throw err;
    }
    const data = (await r.json()) as any[];
    for (const repo of data) {
      out.push({
        name: repo.name,
        full_name: repo.full_name,
        description: repo.description,
        language: repo.language,
        topics: repo.topics || [],
        stargazers_count: repo.stargazers_count,
        html_url: repo.html_url,
        starred_at: repo.starred_at ?? null,
      });
    }
    if (data.length < PER_PAGE) break;
    page += 1;
    if (page > 100) break;
  }
  return out;
}

export async function fetchUserStarsWithToken(
  accessToken: string,
  login: string,
): Promise<StarredData> {
  const publicStarsPath = `/users/${encodeURIComponent(login)}/starred`;
  let repos = await fetchStarredPages(accessToken, publicStarsPath);
  if (repos.length === 0) {
    repos = await fetchStarredPages(undefined, publicStarsPath);
  }
  return {
    user: login,
    fetchedAt: new Date().toISOString(),
    count: repos.length,
    repos,
  };
}

export function oauthConfigured(): boolean {
  return readinessStatus().ok;
}
