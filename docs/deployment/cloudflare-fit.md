# Cloudflare FIT hosting

This document defines the Cloudflare deployment path for Aura Logbook's web
FIT environment. The repository implementation includes Pages Functions for
the same-origin API proxy and database readiness probe. FIT is live at
`https://aura-staging.gemsforge.com` (Pages project `aura-logbook-fit`).
Cloudflare Pages, Access, Tunnel, host, and DNS changes still require
owner-controlled Cloudflare account access.

## Deployment boundary

Cloudflare Pages serves the React/Vite web app and its Pages Functions. The
.NET API remains a separate process on an owner-controlled, always-on host.
Cloudflare Tunnel gives that loopback API an outbound route, while Cloudflare
Access requires the Pages Function's server-side service identity to reach it.
Aura's JWT authentication and user-scoped authorization remain in place.

```mermaid
flowchart LR
  B[Browser] -->|member policy| A[Cloudflare Access]
  A --> P[Pages UI]
  P -->|same-origin /api/* and /health/database| F[Pages Functions]
  F -->|server-side Access service token| G[Access Service Auth]
  G --> T[Cloudflare Tunnel]
  T -->|loopback only| API[ASP.NET Core API]
  API --> DB[(FIT SQLite)]
  API --> M[(FIT private media)]
```

Tunnel supplies connectivity, not compute or persistent storage. If the API
host sleeps, loses power or network, or its API/connector stops, the UI can
remain available while API calls fail. Run one API process for SQLite's
single-writer model. Keep the FIT database and private media together on
durable storage and back them up as one recovery set.

## Pages project settings

Keep the repository root as the Pages project root so the root-level
`functions/` directory is included. Use the Vite app as the build target:

| Setting | FIT value |
| --- | --- |
| Pages project | `aura-logbook-fit`, connected to `GemsForge/aura-logbook-api` |
| Production branch | `staging` (Pages calls this environment "Production"; for this project it is FIT) |
| Preview deployments | Off (`None`) |
| Framework preset | None / custom |
| Root directory | Repository root |
| Build command | `npm ci --prefix aura-ui && npm run build --prefix aura-ui -- --mode "${AURA_BUILD_MODE:-production}"` |
| Build output directory | `aura-ui/dist` |
| Build variable `VITE_API_BASE_URL` | `/api` |
| Build secret `NODE_AUTH_TOKEN` | Classic GitHub token, `read:packages` only, for `@gemsforge/*` (#521; set 16 Dec 2026) |

The FIT developer console needs more build and Function variables; they are
listed in [FIT Pages configuration](../development-toolbar.md#4-fit-pages-configuration).

**Decided (owner, 22 Dec 2026, [#481](https://github.com/GemsForge/aura-logbook-api/issues/481)):**
hosted verification uses FIT only. Preview deployments stay off, so a branch is
checked by CI and locally before it merges, then on FIT after the merge to
`staging`. Turning Preview on later needs its own non-production settings and
Access service token.

Configure the same-origin proxy's runtime bindings in the Cloudflare Pages
project. Set `API_TUNNEL_URL` to the verified HTTPS API origin as a non-secret
Function variable. Set `ACCESS_SERVICE_TOKEN_CLIENT_ID` and
`ACCESS_SERVICE_TOKEN_CLIENT_SECRET` as encrypted Function secrets. Never put
Access credentials in a `VITE_*` value, static asset, `.env` committed to Git,
or browser storage.

For local Pages Function development, use Wrangler's ignored `.dev.vars` file
at the repository root with synthetic/non-production values only. Never commit
this file. The current repo does not commit a Wrangler deployment manifest:
the actual Pages project's Git settings and bindings must be inspected before
choosing a manifest, to avoid configuration drift or duplicate bindings.

## Pages Function routes

- `functions/api/[[path]].ts` forwards Aura `/api/*` calls to the fixed
  `API_TUNNEL_URL`, preserving method, path, query, body, and Aura bearer token.
- `functions/health/database.ts` forwards only GET/HEAD to the API's
  `/health/database` route so deployment smoke checks can stay behind Access.
- Both routes discard caller-provided Cloudflare service-token headers and
  attach the configured server-side credentials. They return generic safe
  failures and do not log request/response content or credentials.
- API-origin redirects are routed back through the Pages origin; redirects to
  external providers (for example Spotify authorization) are preserved.
- Keep provider callbacks on the same-origin `/api/...` route so the Function
  supplies the Access identity before the API handles the callback.

**Static pages skip Functions.** Pages derives its routes from the `functions/`
files, so only these paths run a Function: `/api/*`, `/health/database`, and
`/__aura_dev/status`, `/__aura_dev/test-clients`, `/__aura_dev/test-login`.
Every other path is served as a static asset. To check the routes after adding
or moving a Function, install the root packages (`npm ci`) and run:

```bash
npx wrangler@4 pages functions build --outdir /tmp/aura-functions --output-routes-path /tmp/aura-routes.json
```

**Example:** `/dashboard` and `/assets/index-<hash>.js` are not in the generated
`include` list, so neither runs a Function.

The API origin is configured as an HTTPS origin only. Do not allow a request
parameter or header to select an upstream host. Cloudflare Access service
authentication proves that the Pages Function can reach the API; it does not
replace Aura login or authorize access to another user's records.

## API host and data

1. Select an owner-controlled host that can stay awake and connected. Install
   the supported .NET runtime and `cloudflared`; run both API and connector as
   restartable host-managed services.
2. Bind the API to loopback (normally `127.0.0.1:5082`) and do not open an
   inbound firewall port. Use ASP.NET `Staging` (`AURA_ENV=FIT`) with startup
   user seeding disabled.
3. Set `Database__ConnectionString` to a durable FIT-only SQLite file and
   `Storage__PrivateMediaPath` to a durable private directory outside
   `wwwroot`. Keep both separate from Development and Production.
4. Keep `Jwt__Key`, OAuth/provider credentials, and any SMTP credentials in
   the host's protected configuration store. Use separate FIT credentials and
   callback URLs. Do not copy Production records or media into FIT.
5. Create a named Tunnel route for the verified API hostname to the loopback
   API. Protect that hostname with an Access Service Auth policy that allows
   only the Pages FIT service token. The UI member policy is separate.
6. Confirm the Access boundary denies a request without the intended service
   identity and accepts the Pages Function. Do not expose the API publicly to
   satisfy a health check.

The API targets .NET 10 (LTS). The FIT host is an OCI Always Free
`VM.Standard.E2.1.Micro` (x86_64) running a self-contained `linux-x64` publish;
follow the [OCI FIT API host runbook](oci-fit-host.md) for VM creation, the
hardened service, Tunnel connector, deploy/rollback, and backups. Re-check
runtime support and redeploy after .NET servicing releases.

## FIT data and test clients

FIT/Staging already has a separate local database (`Data/auralogbook-fit.db`)
and startup user seeding disabled. Hosted FIT must override the local path with
durable storage. Use only the synthetic FIT identities and records tracked in
[issue #475](https://github.com/GemsForge/aura-logbook-api/issues/475); never
use real client details or Production records. The developer console (the
shared GemsForge dev console since #521) is a separate development-only helper
from issues #479, #484, and #485. It must not
be bundled as a Production control surface.

## Verification and rollback

Before calling FIT hosting verified, capture evidence that:

- Pages deployed the intended commit and compiled the Pages Functions.
- The UI member policy and API Service Auth policy allow/deny the intended
  identities.
- The Pages Function reaches the API through Access and Tunnel, and direct
  access without the intended service identity is denied.
- Aura login, reference data, a synthetic-user-owned read/write/delete flow,
  media upload/download, and configured provider callbacks work.
- `GET /health/database` returns healthy through the Pages route.
- FIT database and private media survive API restart and host reboot.
- Build output, browser assets, and logs contain no service credentials, JWTs,
  journal text, or private photos.

### Verify a UI deployment

1. **Commit:** in Cloudflare, open **Workers & Pages → `aura-logbook-fit` →
   Deployments**. The active deployment must show the `staging` commit you
   expect and a successful status.
2. **Build log:** it must include `Compiled Worker successfully` (the Functions)
   and `Your site was deployed!`. Don't copy variable values out of the log.
3. **Site:** open `https://aura-staging.gemsforge.com`, sign in through Access
   and check that the dashboard loads for a synthetic client.
4. **API path:** `/health/database` on the same site returns `healthy`.

### Roll back the UI

Use this when a new FIT build is broken and the previous one worked. It changes
only the UI and its Functions; the API, database, and media stay as they are.

1. **Note the current deployment** in **Workers & Pages → `aura-logbook-fit` →
   Deployments**: its ID and commit.
2. **Pick the last good deployment:** a successful `staging` deployment. Check
   that its UI still works with the API version now on FIT.
3. **Roll back:** open that deployment's menu and choose **Rollback to this
   deployment**.
4. **Verify** with the four checks above, expecting the older commit.
5. **Fix `staging`:** revert or fix the bad change through a story PR. The next
   push to `staging` deploys automatically and replaces the rollback.
6. **Return without a new build**, if the rollback wasn't needed: repeat step 3
   on the deployment you noted in step 1.

**How a FIT UI rollback runs**

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"Comfortaa, Verdana, sans-serif","fontSize":"15px","background":"#ffffff","textColor":"#1f2a22","primaryColor":"#f4f4f2","primaryTextColor":"#1f2a22","primaryBorderColor":"#365e3c","secondaryColor":"#ffffff","secondaryTextColor":"#1f2a22","secondaryBorderColor":"#5f6b66","tertiaryColor":"#ffffff","tertiaryTextColor":"#1f2a22","tertiaryBorderColor":"#5f6b66","lineColor":"#365e3c","clusterBkg":"#ffffff","clusterBorder":"#5f6b66","titleColor":"#1f2a22","edgeLabelBackground":"#ffffff","nodeTextColor":"#1f2a22","cScale0":"#365e3c","cScaleLabel0":"#ffffff","cScale1":"#e3ede4","cScaleLabel1":"#1f2a22","cScale2":"#f4f4f2","cScaleLabel2":"#1f2a22","cScale3":"#e3ede4","cScaleLabel3":"#1f2a22","cScale4":"#f4f4f2","cScaleLabel4":"#1f2a22","cScale5":"#e3ede4","cScaleLabel5":"#1f2a22","cScale6":"#f4f4f2","cScaleLabel6":"#1f2a22","cScale7":"#e3ede4","cScaleLabel7":"#1f2a22","cScale8":"#f4f4f2","cScaleLabel8":"#1f2a22","cScale9":"#e3ede4","cScaleLabel9":"#1f2a22","cScale10":"#f4f4f2","cScaleLabel10":"#1f2a22","cScale11":"#e3ede4","cScaleLabel11":"#1f2a22","cScalePeer0":"#365e3c","cScalePeer1":"#365e3c","cScalePeer2":"#365e3c","cScalePeer3":"#365e3c","cScalePeer4":"#365e3c","cScalePeer5":"#365e3c","cScalePeer6":"#365e3c","cScalePeer7":"#365e3c","cScalePeer8":"#365e3c","cScalePeer9":"#365e3c","cScalePeer10":"#365e3c","cScalePeer11":"#365e3c","cScaleInv0":"#365e3c","cScaleInv1":"#365e3c","cScaleInv2":"#365e3c","cScaleInv3":"#365e3c","cScaleInv4":"#365e3c","cScaleInv5":"#365e3c","cScaleInv6":"#365e3c","cScaleInv7":"#365e3c","cScaleInv8":"#365e3c","cScaleInv9":"#365e3c","cScaleInv10":"#365e3c","cScaleInv11":"#365e3c"},"flowchart":{"curve":"linear","padding":14,"nodeSpacing":36,"rankSpacing":44,"htmlLabels":true,"wrappingWidth":300,"useMaxWidth":false},"themeCSS":".cluster-label, .cluster-label span, .titleText, .section text, b, strong { font-family: Georgia, 'Times New Roman', serif; } .cluster-label span { font-weight: 700; } .edgeLabel { color: #5f6b66; } .eventWrapper { filter: none; }","timeline":{"useMaxWidth":false,"padding":8}}}%%
%% title: How a FIT UI rollback runs
%% caption: The rollback is temporary; the next push to staging replaces it.
flowchart TB
  A["<b>Broken FIT build</b><br/>note its deployment ID"]:::key --> B["<b>Roll back</b><br/>last good Pages deployment"]
  B --> C["<b>Run the four checks</b><br/>FIT site"]
  C --> D["<b>Fix staging</b><br/>story PR"]
  D --> E["<b>New FIT build</b><br/>Pages deploys the fix"]
  classDef key fill:#365e3c,stroke:#365e3c,color:#ffffff,font-weight:bold
```

**Caption:** the rollback is temporary; the next push to `staging` replaces it.

**Example (tested 23 Dec 2026 UTC):** FIT went from `ca30339` to `3a6bbdc` and
back within about a minute, and the signed-in dashboard, health, and journal API
worked after each switch. The test used the Cloudflare API's rollback call, not
the dashboard menu, and both commits had the same UI code. See the
[#481 evidence](https://github.com/GemsForge/aura-logbook-api/issues/481#issuecomment-7979806141).

### Restore the API or data

Restore API code from a retained release independently of the UI. Treat data
recovery separately: take a backup first and use
[database recovery](../database-recovery.md). Do not delete or restore over
Production data as a first response.

API releases to the FIT host can deploy automatically from `staging`; see
[Automatic FIT API deploys](fit-api-auto-deploy.md).

## Related issues

- [#477 FIT API host, Tunnel, and data boundary](https://github.com/GemsForge/aura-logbook-api/issues/477)
- [#478 Pages UI and same-origin proxy](https://github.com/GemsForge/aura-logbook-api/issues/478)
- [#481 Pages FIT deployment and rollback](https://github.com/GemsForge/aura-logbook-api/issues/481)
- [#479 developer console toolbar](https://github.com/GemsForge/aura-logbook-api/issues/479)
- [#483 Pages API proxy](https://github.com/GemsForge/aura-logbook-api/issues/483)
- [#484 local API lifecycle controls](https://github.com/GemsForge/aura-logbook-api/issues/484)
- [#485 synthetic client selector](https://github.com/GemsForge/aura-logbook-api/issues/485)
- [#522 automatic FIT API deploys](https://github.com/GemsForge/aura-logbook-api/issues/522)

See [Cloudflare Pages build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/), [Pages Functions routing](https://developers.cloudflare.com/pages/functions/routing/), [Pages bindings and secrets](https://developers.cloudflare.com/pages/functions/bindings/), [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectivity-options/), and [Access service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/) for current provider instructions.
