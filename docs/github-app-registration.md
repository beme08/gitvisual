# Registering the GitVisual GitHub App

Register a **GitHub App**, not an OAuth App, under the account that will maintain
GitVisual. GitHub Developer Program membership identifies the maintainer as an
integration developer, but it does not replace this app registration.

## General settings

| Setting | Value |
| --- | --- |
| GitHub App name | `Git Visual` |
| Description | `Visualize your GitHub starred repositories as an interactive treemap.` |
| Homepage URL | The deployed `APP_ORIGIN`; use `http://localhost:4321` during local development |
| Callback URL | `APP_ORIGIN/api/auth/callback` |
| Expire user authorization tokens | Enabled |
| Request user authorization during installation | Disabled |
| Webhook | Disabled |

Do not create a private key. GitVis uses GitHub App user authorization and does
not authenticate as an installation.

## Permissions

Set every repository, organization, and account permission to **No access**.

Do not subscribe to events. The app reads stars when an authorized user asks it
to; it does not need webhooks.

## Installation

Choose **Any account** so other GitHub users can authorize the public app. A
user does not need to install GitVisual on a repository for this user-to-server
flow.

After registration, generate one client secret and put these values only in the
local or hosting secret store:

```dotenv
GITHUB_APP_CLIENT_ID=Iv1.example
GITHUB_APP_CLIENT_SECRET=replace-with-secret-store-value
```

The client id is not the numeric app id. Never commit either a client secret or
a generated private key.

Before launch, replace any localhost homepage and callback values with the exact
HTTPS production origin, then run the two-user checks in the README.
