# Developer console

**What it is:** Aura's development aid, now the shared GemsForge dev console (#521). The same
`<gf-dev-console>` element and `gf-dev` companion run in every GemsForge app, so local controls and dev
data look and work the same everywhere. It replaced Aura's own toolbar and launcher code (#484, #485).

**Where it comes from:** [`@gemsforge/dev-console`](https://github.com/GemsForge/ui/tree/staging/packages/dev-console)
(the element, in `aura-ui`) and [`@gemsforge/dev-companion`](https://github.com/GemsForge/ui/tree/staging/packages/dev-companion)
(the launcher and the hosted handler, at the repository root), both installed from GitHub Packages.
Aura's settings live in [`gemsforge.dev.json`](../gemsforge.dev.json).

## 1. What it shows

| Area | Local `npm run dev` | FIT Preview site | Production |
| --- | --- | --- | --- |
| **Health** | API (`/health/database`) and UI readiness | FIT API readiness through Access and Tunnel | Absent |
| **Services** | API and UI: state, PID, port, uptime, restarts, Start/Stop/Restart | Never: no process code ships to Pages | Absent |
| **Git** | Branch, last commit, uncommitted files, ahead/behind `origin/staging` and `origin/master`, Fetch | Never | Absent |
| **Test data** | Two synthetic test clients from the local file | Two synthetic test clients from the FIT secret | Absent |

**Example:** you stop the API from the console, change a controller, then press **Start API**. The UI
stays up the whole time, and the services row shows the new PID and an uptime counting from zero.

## 2. Run it locally

**Install once,** from the repository root. Both installs need a GitHub token with `read:packages` in
`NODE_AUTH_TOKEN` (the `.npmrc` files point `@gemsforge` at GitHub Packages):

```bash
npm ci                 # gf-dev companion and the FIT Functions' hosted handler
npm ci --prefix aura-ui
```

**Start:** `npm run dev`. `Scripts/dev.mjs` keeps Aura's own rules (API and UI ports, the local
`VITE_API_BASE_URL`, DEV/FIT/PRO, which variables each child may see) and hands process control,
status, git and test sign-in to the shared companion. **Ctrl+C** stops everything.

- **Ports:** UI `58407`, API `5082` (or the port in `aura-ui/.env.local` or `AURA_API_PORT`),
  companion `58408` (`AURA_DEV_CONTROL_PORT` or `GF_DEV_CONTROL_PORT` overrides it). The console shows
  the ports actually used.
- **API exits:** the UI stays up and the launcher says to restart the API from the console.
- **UI exits:** the launcher stops everything, because the console lives on that page.
- **Secrets stay with the API:** each child gets its environment from the Aura plan. Connection strings,
  keys and tokens reach the API only, never Vite. The companion adds only its per-run `GF_DEV_*` values.
- **When it is off:** a production (`AURA_ENV=PRO`) or remote API run starts both services without the
  companion and without the console.

**How a console request reaches the companion**

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"Comfortaa, Verdana, sans-serif","fontSize":"15px","background":"#ffffff","textColor":"#1f2a22","primaryColor":"#f4f4f2","primaryTextColor":"#1f2a22","primaryBorderColor":"#365e3c","secondaryColor":"#ffffff","secondaryTextColor":"#1f2a22","secondaryBorderColor":"#5f6b66","tertiaryColor":"#ffffff","tertiaryTextColor":"#1f2a22","tertiaryBorderColor":"#5f6b66","lineColor":"#365e3c","clusterBkg":"#ffffff","clusterBorder":"#5f6b66","titleColor":"#1f2a22","edgeLabelBackground":"#ffffff","nodeTextColor":"#1f2a22","cScale0":"#365e3c","cScaleLabel0":"#ffffff","cScale1":"#e3ede4","cScaleLabel1":"#1f2a22","cScale2":"#f4f4f2","cScaleLabel2":"#1f2a22","cScale3":"#e3ede4","cScaleLabel3":"#1f2a22","cScale4":"#f4f4f2","cScaleLabel4":"#1f2a22","cScale5":"#e3ede4","cScaleLabel5":"#1f2a22","cScale6":"#f4f4f2","cScaleLabel6":"#1f2a22","cScale7":"#e3ede4","cScaleLabel7":"#1f2a22","cScale8":"#f4f4f2","cScaleLabel8":"#1f2a22","cScale9":"#e3ede4","cScaleLabel9":"#1f2a22","cScale10":"#f4f4f2","cScaleLabel10":"#1f2a22","cScale11":"#e3ede4","cScaleLabel11":"#1f2a22","cScalePeer0":"#365e3c","cScalePeer1":"#365e3c","cScalePeer2":"#365e3c","cScalePeer3":"#365e3c","cScalePeer4":"#365e3c","cScalePeer5":"#365e3c","cScalePeer6":"#365e3c","cScalePeer7":"#365e3c","cScalePeer8":"#365e3c","cScalePeer9":"#365e3c","cScalePeer10":"#365e3c","cScalePeer11":"#365e3c","cScaleInv0":"#365e3c","cScaleInv1":"#365e3c","cScaleInv2":"#365e3c","cScaleInv3":"#365e3c","cScaleInv4":"#365e3c","cScaleInv5":"#365e3c","cScaleInv6":"#365e3c","cScaleInv7":"#365e3c","cScaleInv8":"#365e3c","cScaleInv9":"#365e3c","cScaleInv10":"#365e3c","cScaleInv11":"#365e3c"},"flowchart":{"curve":"linear","padding":14,"nodeSpacing":36,"rankSpacing":44,"htmlLabels":true,"wrappingWidth":300,"useMaxWidth":false},"themeCSS":".cluster-label, .cluster-label span, .titleText, .section text, b, strong { font-family: Georgia, 'Times New Roman', serif; } .cluster-label span { font-weight: 700; } .edgeLabel { color: #5f6b66; } .eventWrapper { filter: none; }","timeline":{"useMaxWidth":false,"padding":8}}}%%
%% title: How a console request reaches the companion
%% caption: The browser never holds the run token; Vite adds it on the server side.
flowchart LR
  A[<b>gf-dev-console</b><br/>Aura page, 58407]:::key -- /__aura_dev/* --> B[<b>Vite proxy</b><br/>adds run token]
  B -- loopback only --> C[<b>gf-dev companion</b><br/>127.0.0.1:58408]
  C -- start, stop, restart --> D[<b>API and UI</b><br/>child processes]
  C -- synthetic login --> E[<b>Aura API</b><br/>/api/Auth/login]
  classDef key fill:#365e3c,stroke:#365e3c,color:#ffffff,font-weight:bold
```

**Caption:** the browser never holds the run token; Vite adds it on the server side.

## 3. Synthetic test clients

**Rule:** the console never creates accounts. Provision exactly two synthetic users in the target
Development or FIT data store through the normal sign-up flow, then list them in the Git-ignored
`Scripts/dev-test-clients.local.json`:

```json
{
  "clients": [
    { "id": "synthetic-a", "label": "Synthetic Test Client A", "email": "a@example.test", "password": "<private test-account password>" },
    { "id": "synthetic-b", "label": "Synthetic Test Client B", "email": "b@example.test", "password": "<private test-account password>" }
  ]
}
```

- **Validation:** labels must say "Test" or "Synthetic", addresses must be at `example.test` or
  `example.com`, passwords 8+ characters, exactly two clients. Anything else turns sign-in off with a
  message that never echoes the file.
- **What the browser sees:** IDs and labels only. The companion signs in through `POST /api/Auth/login`
  and returns only the session token.
- **Switching:** when someone is signed in, the console asks first. Aura's adapter
  (`aura-ui/src/components/dev/AuraDevConsole.tsx`) then clears every RTK Query cache and the old session,
  hydrates the new one and opens the dashboard.
- **Active client (dev-console 0.2.0, #570):** after a switch the Test data line shows **Signed in as**
  *label* and the dropdown keeps that client across reloads. The console remembers only the synthetic id
  and label in `localStorage`, never the token, and clears both when Aura signs out (`isSignedIn` reads
  `auth.isAuthenticated`).

**Example:** signed in as Client A, you pick Client B. A dialog warns that unsaved changes will be lost;
after **Switch**, Client A's moods are gone from the cache and the dashboard loads Client B's.

## 4. FIT Pages configuration

**Build variables** (Preview/FIT only):

| Name | FIT Preview value |
| --- | --- |
| `AURA_BUILD_MODE` | `fit` |
| `VITE_API_BASE_URL` | `/api` |
| `VITE_AURA_DEV_TOOLBAR` | `true` |
| `VITE_AURA_ENV` | `FIT` |
| `NODE_AUTH_TOKEN` | Secret: classic token, `read:packages` only (also needed by Production builds) |

**Build command,** so normal Production deployments stay excluded by default. Pages installs the root
`package.json` (the hosted handler) by itself before this runs:

```bash
npm ci --prefix aura-ui && npm run build --prefix aura-ui -- --mode "${AURA_BUILD_MODE:-production}"
```

**Functions variables** (Preview/FIT only): `AURA_ENV=FIT`, `AURA_DEV_TOOLBAR_ENABLED=true`, and the
encrypted secret `AURA_DEV_TEST_CLIENTS_JSON` with the same two synthetic entries. The existing
`API_TUNNEL_URL` and Access service-token bindings must point to the isolated FIT API.

- **What the Functions do:** `functions/_lib/devConsole.ts` passes Aura's Access/Tunnel `callFitApi` to
  the shared `createHostedConsole`. It answers readiness, a redacted client list and synthetic login.
- **Fails closed:** every `/__aura_dev/*` route is a 404 unless `AURA_ENV` is `FIT` and the flag is
  `true`; a name starting with "prod" is always refused.

**Production:** build in `production` mode, set `VITE_AURA_DEV_TOOLBAR=false`, and leave every
developer-only Function variable and secret unset. Never use the console with Production data.

## 5. Verification

- **Production bundle:** `npm run build --prefix aura-ui` output has no `gf-dev-console`,
  `gf-dev-session` or `__aura_dev`. CI's "Check the production bundle has no dev console" step fails if
  it does.
- **FIT build:** with `AURA_BUILD_MODE=fit` and the variables above, the console shows health and test
  clients, and no services or git.
- **Local:** start, stop, restart, an unexpected API exit, both synthetic clients, and cache clearing on
  switch.
- **Tests:** `node --test Scripts/dev.test.mjs` (launcher) and `npm run test:run --prefix aura-ui`
  (adapter and FIT Functions).

Cloudflare resources, Access, Tunnel and FIT storage are tracked in
[#477](https://github.com/GemsForge/aura-logbook-api/issues/477),
[#478](https://github.com/GemsForge/aura-logbook-api/issues/478),
[#483](https://github.com/GemsForge/aura-logbook-api/issues/483),
[#484](https://github.com/GemsForge/aura-logbook-api/issues/484) and
[#485](https://github.com/GemsForge/aura-logbook-api/issues/485).
