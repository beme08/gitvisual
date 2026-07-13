import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const port = 43000 + Math.floor(Math.random() * 1000);
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["./dist/server/entry.mjs"], {
  cwd: new URL("..", import.meta.url),
  env: {
    ...process.env,
    APP_ORIGIN: origin,
    HOST: "127.0.0.1",
    NODE_ENV: "production",
    GITHUB_APP_CLIENT_ID: "smoke-client-id",
    GITHUB_APP_CLIENT_SECRET: "smoke-client-secret",
    PORT: String(port),
    SESSION_SECRET: "smoke-session-secret-32-characters-minimum",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverOutput = "";
server.stdout.on("data", (chunk) => (serverOutput += chunk));
server.stderr.on("data", (chunk) => (serverOutput += chunk));

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`server exited early\n${serverOutput}`);
    try {
      const response = await fetch(`${origin}/api/health/live`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`server did not become live\n${serverOutput}`);
}

async function stopServer() {
  if (server.exitCode !== null) return;
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill("SIGTERM");
  await Promise.race([
    exited,
    new Promise((resolve) =>
      setTimeout(() => {
        server.kill("SIGKILL");
        resolve();
      }, 2000)
    ),
  ]);
}

try {
  await waitForServer();

  const ready = await fetch(`${origin}/api/health/ready`);
  assert.equal(ready.status, 200);
  assert.equal((await ready.json()).ok, true);
  assert.equal(ready.headers.get("cache-control"), "no-store");

  const home = await fetch(origin);
  assert.equal(home.status, 200);
  const homeHtml = await home.text();
  assert.match(homeHtml, /id="treemap"/);
  assert.match(homeHtml, /Demo snapshot/);
  assert.match(homeHtml, /Tile area shows popularity/);
  assert.match(homeHtml, /href="\/favicon\.svg"/);
  assert.match(homeHtml, /property="og:title"/);
  assert.match(home.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  assert.equal(home.headers.get("x-content-type-options"), "nosniff");
  assert.equal(home.headers.get("x-frame-options"), "DENY");

  const me = await fetch(`${origin}/api/auth/me`);
  assert.deepEqual(await me.json(), { user: null });
  assert.equal(me.headers.get("cache-control"), "no-store");

  const stars = await fetch(`${origin}/api/stars/me`);
  assert.equal(stars.status, 401);
  assert.equal(stars.headers.get("cache-control"), "no-store");

  const login = await fetch(`${origin}/api/auth/login`, { redirect: "manual" });
  assert.equal(login.status, 302);
  const authorizationUrl = new URL(login.headers.get("location"));
  assert.equal(authorizationUrl.origin, "https://github.com");
  assert.equal(authorizationUrl.pathname, "/login/oauth/authorize");
  assert.equal(authorizationUrl.searchParams.get("redirect_uri"), `${origin}/api/auth/callback`);
  assert.equal(authorizationUrl.searchParams.has("scope"), false);
  assert.equal(authorizationUrl.searchParams.get("code_challenge_method"), "S256");
  assert.ok((authorizationUrl.searchParams.get("code_challenge") ?? "").length >= 43);
  assert.ok((authorizationUrl.searchParams.get("state") ?? "").length >= 32);

  console.log("smoke: production health, headers, auth redirect, and unauthenticated API checks passed");
} catch (error) {
  console.error(error);
  if (serverOutput) console.error(serverOutput);
  process.exitCode = 1;
} finally {
  await stopServer();
}
