/**
 * GitHub OAuth helpers. Uses @octokit/auth-oauth-app for the token exchange
 * and a raw fetch for /user. No access token ever leaves this module.
 */
import { createOAuthAppAuth } from "@octokit/auth-oauth-app";

function clientId() {
  const v = process.env.OAUTH_CLIENT_ID;
  if (!v) throw new Error("OAUTH_CLIENT_ID is not set");
  return v;
}
function clientSecret() {
  const v = process.env.OAUTH_CLIENT_SECRET;
  if (!v) throw new Error("OAUTH_CLIENT_SECRET is not set");
  return v;
}

export function githubAuthorizeUrl(state: string, redirectUri: string): string {
  const u = new URL("https://github.com/login/oauth/authorize");
  u.searchParams.set("client_id", clientId());
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("scope", "read:user");
  u.searchParams.set("state", state);
  u.searchParams.set("allow_signup", "true");
  return u.toString();
}

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string
): Promise<{ token: string; login: string }> {
  const auth = createOAuthAppAuth({
    clientId: clientId(),
    clientSecret: clientSecret(),
  });
  const result = await auth({ type: "oauth-user", code, redirectUrl: redirectUri });
  const token = result.authentication.token;

  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "user-agent": "gitvis",
    },
  });
  if (!userRes.ok) {
    throw new Error(`GitHub /user returned ${userRes.status}`);
  }
  const user = (await userRes.json()) as { login: string };
  return { token, login: user.login };
}

export async function fetchUserStarsWithToken(accessToken: string): Promise<any> {
  const out: any[] = [];
  let page = 1;
  const PER_PAGE = 100;
  while (true) {
    const r = await fetch(
      `https://api.github.com/user/starred?per_page=${PER_PAGE}&page=${page}`,
      {
        headers: {
          authorization: `Bearer ${accessToken}`,
          accept: "application/vnd.github+json",
          "user-agent": "gitvis",
        },
      }
    );
    if (!r.ok) {
      const err: any = new Error(`GitHub /user/starred returned ${r.status}`);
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
  return {
    user: "",
    fetchedAt: new Date().toISOString(),
    count: out.length,
    repos: out,
  };
}

export function oauthConfigured(): boolean {
  return Boolean(process.env.OAUTH_CLIENT_ID && process.env.OAUTH_CLIENT_SECRET);
}
