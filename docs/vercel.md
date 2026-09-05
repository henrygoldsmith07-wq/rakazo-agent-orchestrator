# Vercel deployment

Rakazo is a persistent application, not a static-only chat widget. Vercel hosts the web shell and
provides a same-origin proxy; PostgreSQL, the API, the Graphile worker, and computer provider stay
on a persistent service (Docker Compose on a VPS, or an equivalent host). This keeps routines,
agent runs, files, and computer sessions durable while still allowing GitHub-driven Vercel
previews and production deploys.

## One-click GitHub import

[Deploy the Rakazo web shell to Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhenrygoldsmith07-wq%2Frakazo-agent-orchestrator&project-name=rakazo-agent-orchestrator&root-directory=.)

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

## Required Vercel variable

Set `RAKAZO_API_ORIGIN` in the Vercel project for Preview and Production, for example
`https://api.example.com`. The root `api/[...path].ts` function forwards `/rpc`, Better Auth,
voice, messaging webhooks, and health requests to that origin. It only accepts the configured
origin and an explicit Rakazo path allowlist; it is not an open proxy.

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
