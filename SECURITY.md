# Security

## Supported versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Email <shkumbin@example.com> (replace with the maintainer's actual address before going public) with a description and reproduction steps. We'll respond within 72 hours.

## OAuth threat model

### What gitvis does

- Requests only the `read:user` OAuth scope. This is the **minimum** scope required to call `GET /user/starred` and `GET /user` for the signed-in user.
- Never requests `repo`, `public_repo`, `read:org`, `delete_repo`, `workflow`, or any write scope.
- Stores the access token only on the server, keyed by an opaque session id. The token never reaches the browser, never enters `localStorage`, and is never logged.

### What you should do as a user

- Before signing in, verify the OAuth consent screen shows only `read:user` (and your GitHub username, no orgs).
- To revoke gitvis's access to your account at any time, visit <https://github.com/settings/applications> and revoke the application.
- Use HTTPS in production. The session cookie is marked `Secure` in production builds.

### What a self-hoster is responsible for

- Keep `OAUTH_CLIENT_SECRET` and `SESSION_SECRET` out of version control. Use environment variables on your host.
- Set a strong `SESSION_SECRET` (32+ random bytes). The app refuses to start in production without one.
- If you deploy more than one instance, replace the in-memory session store in `src/server/session.ts` with a shared store (Redis, KV) so sessions work across instances. The v1 in-memory store does not.
- Keep Node and dependencies up to date.

### What gitvis does NOT do

- It does not write to your GitHub account, ever.
- It does not request scopes that would let it read your private repos, your orgs, or your gists.
- It does not track you, set cookies for analytics, or call third-party services beyond `api.github.com`.
