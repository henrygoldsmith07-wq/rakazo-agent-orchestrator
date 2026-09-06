# Vercel deployment

Rakazo is a persistent application, not a static-only chat widget. The supported deployment is
Vercel for the web shell and same-origin proxy plus a persistent API, PostgreSQL, Graphile worker,
and computer provider (Docker Compose on a VPS, or an equivalent host).

## One-click GitHub import

Import your GitHub repository into Vercel with the repository root as the project root.

The repository root must be the Vercel project root. `vercel.json` supplies the pnpm install command,
the Vite build command, the root `dist` output directory, SPA fallback, and API rewrites. The build
stages the web package's `apps/web/dist` output into the repository root and the legacy `apps/api`
project root, so it also works when a Vercel project was initially configured with that app as its
Root Directory. Small app-root wrappers keep the command resolvable during that transition.
Importing the repository enables preview deployments for branches and production deployments from
the configured production branch.

If the Vercel dashboard currently has Root Directory set to `apps/web`, clear that override and
redeploy from the repository root. The API proxy lives in the root `api/` directory; an app-root
deployment would omit it and leave the shell unable to reach `/rpc` and authentication.

## API connection modes

For the recommended persistent setup, set `RAKAZO_API_ORIGIN` in the Vercel project for Preview
and Production, for example `https://api.example.com`. The root `api/proxy.ts` function forwards
`/rpc`, Better Auth, voice, messaging webhooks, and health requests to that origin. It only accepts
the configured origin and an explicit Rakazo path allowlist; it is not an open proxy.

## Google account creation

Rakazo keeps email/password registration and can also create or sign users in with Google. Add
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the persistent API environment. The Google OAuth
client must be a **Web application** client with these redirect
URIs:

```text
http://localhost:5173/api/auth/callback/google
http://127.0.0.1:5173/api/auth/callback/google
https://your-project.vercel.app/api/auth/callback/google
```

Use the exact public origin configured in `BETTER_AUTH_URL` for the production URI. The sign-in
screen only shows the Google button after the API reports both credentials as configured; existing
users can link the verified Google identity automatically, while a new Google identity follows the
same signup policy and allowlist as email registration.

The web shell is also a Progressive Web App. On a supported browser, choose **Install Rakazo** on
the welcome or sign-in screen; iOS Safari uses its Share menu and **Add to Home Screen**. The
service worker caches the shell for a quick offline launch but deliberately never caches API, RPC,
health, or OAuth requests.

The same-origin proxy covers the control plane. Interactive `/novnc/*` screen sessions still need
the persistent web/reverse-proxy host because noVNC upgrades an HTTP connection to WebSocket; do
not point a Docker/local screen capability at the Vercel URL. For Box or another external screen
provider, expose a dedicated WebSocket-capable reverse-proxy route in front of the persistent host
and keep `WEB_ORIGIN` aligned with that route.

## API-side values

The persistent API must trust the Vercel origin:

```dotenv
WEB_ORIGIN=https://your-project.vercel.app
BETTER_AUTH_URL=https://your-project.vercel.app
API_URL=https://api.example.com
GOOGLE_CLIENT_ID=your-google-web-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

Keep the API's `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ENCRYPTION_KEY`, model credentials, and
computer-provider credentials on the persistent host. Use `SANDBOX_PROVIDER=e2b`, `daytona`, or
`box` for a public deployment; Docker computers require a Docker supervisor on that host.

## Local verification

```bash
pnpm --filter @rakazo/web build
```

To exercise the same proxy locally, install the Vercel CLI and run `vercel dev` from the repository
root with `RAKAZO_API_ORIGIN` set. Do not commit `.vercel` or any environment files.

Vercel cannot replace the worker or persistent computer host in this architecture. If you need a
single-host deployment with local computers, use the [self-hosting guide](./self-host.md) instead.
