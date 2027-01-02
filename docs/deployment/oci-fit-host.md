# OCI FIT API host

This runbook sets up the always-on host that runs the Aura Logbook API for the
Cloudflare FIT environment ([#480](https://github.com/GemsForge/aura-logbook-api/issues/480),
storage in [#482](https://github.com/GemsForge/aura-logbook-api/issues/482)).
The host is an Oracle Cloud Infrastructure (OCI) **Always Free** VM, chosen in
the [first hosting pilot](../first-hosting-pilot.md). The current FIT host is a
`VM.Standard.E2.1.Micro` (x86_64, 1 OCPU, 1 GB) because Ampere A1 capacity was
unavailable in US East (Ashburn); the scripts also support `VM.Standard.A1.Flex`
(arm64) if capacity frees up. Cloudflare Pages, Access, and
the same-origin proxy are covered by the [Cloudflare FIT runbook](cloudflare-fit.md).

```mermaid
flowchart LR
  P[Pages Functions] -->|Access service token| T[Cloudflare Tunnel]
  subgraph VM[OCI Always Free VM - no inbound app port]
    C[cloudflared service] --> API[aura-api.service<br/>127.0.0.1:5082]
    API --> D[(/var/lib/aura-fit<br/>SQLite + private media)]
    B[aura-fit-backup.timer] --> D
  end
  T --> C
```

Files used here live in [`deploy/oci-fit/`](../../deploy/oci-fit/):

| File | Purpose |
| --- | --- |
| `bootstrap-host.sh` | One-time host preparation (packages, `aura` user, directories, units). |
| `aura-api.service` | Hardened systemd unit; loopback-only API as the `aura` user. |
| `aura-api.env.example` | Template for `/etc/aura-api/aura-api.env` (FIT settings and secrets). |
| `backup-fit.sh`, `aura-fit-backup.{service,timer}` | Daily online backup of database + media as one archive. |
| `offsite-backup.sh`, `aura-fit-offsite.service` | Copies each archive to OCI Object Storage after a successful backup. |
| `deploy-fit.sh` | Workstation script: publish, upload, switch, health-check, auto-revert; `--rollback`. |

## Current FIT host (provisioned 2026-12-07)

As-built record of the live FIT host. Public and home IP addresses, OCIDs, and
secrets are intentionally not stored here; look them up in the OCI console.

| Item | Value |
| --- | --- |
| Tenancy | OCI Free Tier (Free Trial, reverts to Always Free); root compartment |
| Region | US East (Ashburn), `us-ashburn-1`; AD-2, fault domain FD-3 |
| Instance | `aura-fit`, launched 2026-12-07 |
| Shape | `VM.Standard.E2.1.Micro` (Always Free, AMD x86_64, 1 OCPU, 1 GB memory) |
| Image | Canonical Ubuntu 24.04 (24.04.5 LTS) |
| Boot volume | Default, about 46.6 GB, in-transit encryption enabled |
| VCN / subnet | `vcn-20261207-0156` (`10.0.0.0/16`), public `subnet-20261207-0156` (`10.0.0.0/24`), both created by the instance wizard |
| Addresses | Private `10.0.0.33`; ephemeral public IPv4 on the primary VNIC (in the OCI console and the operator's `~/.ssh/config` `Host aura-fit-direct` break-glass entry) |
| SSH | `ubuntu` via alias `aura-fit`, dedicated ed25519 key `~/.ssh/aura_fit_ed25519` (comment `aura-fit-oci`) on the operator workstation; through Cloudflare Tunnel at `aura-ssh-fit.gemsforge.com` ([SSH access](oci-ssh-access.md)) |

- **Why Micro:** Ampere `VM.Standard.A1.Flex` returned **Out of capacity** in
  all three Ashburn ADs (AD-1, AD-2, AD-3) on 2026-12-07. The scripts still
  support A1 if capacity frees up. Select the shape before the image, or the
  image list stays filtered to the wrong architecture.
- **Public IP:** the wizard would not assign a public IPv4 while also creating
  the subnet, so an ephemeral public IP was attached afterwards (step 1).
- **Security list** (Default Security List for the VCN): originally ingress
  TCP 22 only from the operator's single home IP (`/32`); ICMP rules left at
  defaults; no other ingress. The API is never exposed. Since #516, SSH goes
  through Cloudflare Tunnel and the TCP 22 rule is removed; see
  [SSH access](oci-ssh-access.md) for the break-glass procedure.
- **Connectivity:** SSH login and outbound HTTPS from the VM verified.
- **Bootstrap:** `deploy/oci-fit/bootstrap-host.sh` run on 2026-12-07 (swap,
  updates, `sqlite3`, `cloudflared`, `aura` user, directories, units).
- Bootstrap verification (2026-12-07, then rebooted for the kernel update):
  2 GB `/swapfile` active after reboot; `cloudflared` 2026.12.0 and
  `sqlite3` 3.45.1 installed; `aura` system user created; directories owned as
  designed (`/var/lib/aura-fit` `aura:aura 0700`, `/etc/aura-api` and
  `/var/backups/aura-fit` `root:root 0700`); `aura-api.service` enabled but
  inactive (no env file or release yet); `aura-fit-backup.timer` active. Only
  SSH (22) and the image's default `rpcbind` (111) listen; the security list
  admits only TCP 22 from the operator IP.
- **Tunnel (step 4, 2026-12-07):** remotely managed Tunnel `aura-api-fit`
  (Cloudflare account for `gemsforge.com`). Ingress:
  `aura-api-fit.gemsforge.com` → `http://127.0.0.1:5082`, catch-all
  `http_status:404`. DNS: proxied CNAME `aura-api-fit` → the tunnel's
  `cfargotunnel.com` name. Connector installed as the `cloudflared` systemd
  service (active and enabled); the dashboard reports the tunnel **Healthy**.
- **Access:** self-hosted application **Aura API FIT** on
  `aura-api-fit.gemsforge.com`, 24 h session, **no policy yet**, so every
  request is denied. Verified 2026-12-07: unauthenticated requests to
  `/health/database` and `/api/...` get a 302 to the Cloudflare Access login and
  never reach the host. The Pages FIT service token and its **Service Auth**
  policy are added with the Pages project
  ([#481](https://github.com/GemsForge/aura-logbook-api/issues/481)).
- After the connector install the host still listens publicly only on 22 and
  111; `cloudflared` metrics bind to loopback.
- **UI (2026-12-07):** Pages project `aura-logbook-fit` builds `staging` (preview
  deployments off) and is served at **`https://aura-staging.gemsforge.com`**. Access app
  **Aura Logbook FIT UI** covers `aura-staging.gemsforge.com`, `aura-logbook-fit.pages.dev`
  and `*.aura-logbook-fit.pages.dev`, allowing only the owner's email. The Pages
  Functions reach the API with the `aura-logbook-fit Pages → API` service token
  (encrypted Pages secrets; Access policy **Aura FIT Pages → API**, Service Auth).
  Verified signed in: `/health/database` healthy with 39 migrations and `/api`
  routes answered by the API; without sign-in every route redirects to Access.

Still pending:

- Fill `/etc/aura-api/aura-api.env` (step 3;
  [#480](https://github.com/GemsForge/aura-logbook-api/issues/480),
  [#482](https://github.com/GemsForge/aura-logbook-api/issues/482)).
- First deploy with `deploy-fit.sh` and step 6 verification.
- Cloudflare Pages project ([#481](https://github.com/GemsForge/aura-logbook-api/issues/481)).
- Turning on [off-host backups](#off-host-backups)
  ([#482](https://github.com/GemsForge/aura-logbook-api/issues/482)).
- End-to-end smoke test ([#451](https://github.com/GemsForge/aura-logbook-api/issues/451)).

Limits for this host: 1 GB memory (2 GB swap file added by bootstrap), possible
Always Free idle reclaim, and no SLA (see [Known limits](#known-limits)).

## 1. Create the VM (owner, in the OCI console)

OCI sign-up needs a card for identity verification. Stay on the Free Tier: do
not upgrade to Pay As You Go, and pick only resources marked **Always Free**.

1. Optionally create a compartment such as `aura-fit` (the root compartment
   also works).
2. **Compute → Instances → Create**. Pick the **shape before the image**; the
   image list is filtered to the selected shape's CPU architecture.
   - Shape: **`VM.Standard.E2.1.Micro`** (Specialty and previous generation,
     Always Free-eligible) or, when available, **Ampere `VM.Standard.A1.Flex`**
     with 1–2 OCPU and 6–12 GB memory.
   - Image: **Canonical Ubuntu 24.04** (not Minimal).
   - Networking: new VCN with a public subnet. If the console will not enable
     **Automatically assign public IPv4 address** while it is also creating the
     subnet, create the instance first, then open **Networking → Attached
     VNICs → (primary VNIC) → IP administration**, edit the private IP, and
     choose **Ephemeral public IP**. The VM needs a public IP for SSH and for
     outbound access (updates, Cloudflare Tunnel).
   - SSH: upload your public key. Keep the private key off shared storage.
   - Boot volume: default 50 GB is enough to start.
3. In the subnet's **security list**, restrict the SSH (22/tcp) ingress source
   to your own IP address for the initial setup. Add **no** other ingress
   rules; the API is never exposed directly. Once the Tunnel is connected
   (step 4), move SSH onto it and remove this rule
   ([SSH access](oci-ssh-access.md)).
4. If the console reports **Out of capacity** for A1, retry later or in another
   availability domain, or use the E2.1.Micro shape. Fall back to running FIT
   on a workstation only as a temporary measure.

Record the public IP in your own `~/.ssh/config` (for example `Host aura-fit`),
not in this repository.

## 2. Prepare the host

```bash
scp -r deploy/oci-fit aura-fit:~/
```

```bash
ssh aura-fit 'cd ~/oci-fit && sudo ./bootstrap-host.sh'
```

With no argument the script prepares a FIT host and records `fit` in
`/etc/aura-api/host-env`; a FIT host bootstrapped before that file existed is
treated as FIT. Production uses `prod` instead (see the
[Production runbook](oci-prod-host.md)).

A FIT host bootstrapped before #507 has no marker file and an older API unit
without the `ConditionPathExists` start guards. Re-run the script on it once
(no argument) after upgrading `deploy/oci-fit` so it records `fit` and installs
the current units.

The script is safe to re-run. On hosts with under 2 GB of memory it first adds
a 2 GB swap file. It installs OS updates, unattended security
upgrades, `sqlite3`, and `cloudflared`; creates the `aura` service user; and
installs the API unit and backup timer. Ubuntu's OCI image keeps a host
firewall that allows only SSH; leave it that way.

## 3. Configure FIT settings and secrets

Copy `aura-api.env.example`, fill it **on the host**, and install it root-only:

```bash
ssh aura-fit
cp ~/oci-fit/aura-api.env.example ~/aura-api.env && nano ~/aura-api.env
sudo install -o root -g root -m 0600 ~/aura-api.env /etc/aura-api/aura-api.env && shred -u ~/aura-api.env
```

- `ASPNETCORE_URLS` stays `http://127.0.0.1:5082`; never bind `0.0.0.0`.
- `Cors__AllowedOrigins__0` is the FIT UI origin on the owned domain,
  `https://aura-staging.gemsforge.com`. Do not use the `*.pages.dev` address as the
  public origin: a Bulk Redirect (`aura_fit_pages_dev_redirects`) sends
  `aura-logbook-fit.pages.dev` there with a 301, keeping path and query.
  Per-deployment `*.aura-logbook-fit.pages.dev` URLs are not redirected so a
  specific build can still be checked, and they stay behind the same Access app.
- Pages issues the custom-domain certificate over HTTP, which Access would
  intercept. A narrow Access app, **Aura FIT UI certificate validation**, bypasses
  only `aura-staging.gemsforge.com/.well-known/acme-challenge/*` so validation and
  renewals succeed; every other path, including the rest of `/.well-known/`, still
  requires sign-in. Keep it while the domain is in use, and keep it no wider than
  the ACME path, which is the only one
  [Pages needs](https://developers.cloudflare.com/pages/platform/known-issues/#custom-domains).
  [Decision](https://claude.ai/code/project/chan_01LNxjmv1iN2fS25CcTkB2K2?thread=cmsg_01LNxjmv1iN2fS25CcTkB2K23k816i2q4H91HQUL7L5eKS) (Dec 13 2026): narrowed from `/.well-known/*` after Security Insights
  flagged it as an overprovisioned Access policy. Anything else ever served
  under `/.well-known/` (for example `assetlinks.json`) needs its own exact-path
  bypass, never a wider wildcard.
- Generate a new FIT-only `Jwt__Key` (`openssl rand -base64 48`). Use FIT
  provider keys and callbacks; never reuse Production values or data.
- Do not paste secret values into chat, issues, logs, or commits.

The database file and media directory are created on first start under
`/var/lib/aura-fit`, which is the only path the service may write.

## 4. Connect the Tunnel

Create a remotely managed Tunnel named `aura-api-fit` in Cloudflare Zero Trust
with a public hostname such as `aura-api-fit.gemsforge.com` →
`http://127.0.0.1:5082`, and protect that hostname with an Access application
whose only policy is **Service Auth** for the Pages FIT service token (see the
[Cloudflare FIT runbook](cloudflare-fit.md#api-host-and-data)). Then install
the connector with the token Cloudflare shows once:

```bash
ssh aura-fit 'sudo cloudflared service install <tunnel-token>'
```

Type the token on the host only. `cloudflared` runs as its own systemd service
and reconnects after reboots.

Create the Access application **before** the public hostname, with no policy
at first, so the hostname is never reachable unauthenticated. Pasting the
install command leaves the token in shell history; clear it afterwards
(`history -c && rm -f ~/.bash_history`). If the token was ever exposed, refresh
it on the tunnel's page in the dashboard and re-run the install command.

Then add the SSH route to the same tunnel. Create its Access application
(owner email only) **first**, then the public hostname
`aura-ssh-fit.gemsforge.com` → `ssh://localhost:22`, and switch the `aura-fit`
alias to it as described in [SSH access](oci-ssh-access.md).

## 5. Deploy the API

From the repository root on a workstation with the .NET 10 SDK:

```bash
deploy/oci-fit/deploy-fit.sh aura-fit
```

The script checks the host CPU over SSH and publishes a self-contained
`linux-x64` (E2.1.Micro) or `linux-arm64` (A1) build (no .NET runtime is
installed on the host), uploads it to a new release directory, takes a
backup, atomically switches `/opt/aura-api/current`, restarts the API, and
polls `http://127.0.0.1:5082/health/database` for up to 60 seconds. If the new
release is unhealthy it switches back to the previous one and exits non-zero.
The five newest releases are kept.

Because the build is self-contained, .NET security patches arrive by
redeploying with an updated SDK. Re-deploy after each .NET servicing release.

## 6. Verify (evidence for #480 and #482)

```bash
ssh aura-fit 'systemctl is-active aura-api cloudflared && curl -fsS http://127.0.0.1:5082/health/database'
```

```bash
ssh aura-fit 'sudo ss -ltnp | grep 5082'
```

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://aura-api-fit.gemsforge.com/health/database
```

Expected: both services `active`, health `healthy`, the listener bound to
`127.0.0.1:5082` only, and the direct tunnel-hostname request **denied** by
Access (a `302`/`403`, never `200`) because it has no service token. Then
confirm the full path through the Pages `/health/database` route as described
in the Cloudflare FIT runbook, reboot the VM (`sudo reboot`), and confirm the
API, tunnel, synthetic FIT records, and media come back.

## Operations

| Task | Command (on the host) |
| --- | --- |
| Status | `systemctl status aura-api cloudflared` |
| API logs | `sudo journalctl -u aura-api -n 200 --no-pager` |
| Tunnel logs | `sudo journalctl -u cloudflared -n 200 --no-pager` |
| Restart API | `sudo systemctl restart aura-api` |
| Backup now | `sudo systemctl start aura-fit-backup` |
| List backups | `sudo ls -lh /var/backups/aura-fit` |
| Last backup result | `systemctl status aura-fit-backup --no-pager` (failures are not alerted yet; #451) |
| Copy backups off the host now | `sudo systemctl start aura-fit-offsite` |
| Last off-host copy result | `sudo journalctl -u aura-fit-offsite -n 20 --no-pager` |
| Active release | `readlink -f /opt/aura-api/current` |

Roll back the API code from a workstation:

```bash
deploy/oci-fit/deploy-fit.sh aura-fit --rollback
```

Code rollback does not restore data, but the previous release starts against
the live database: it applies its migrations and, when
`Database:ImportReflectionsOnStartup` is on (the default), re-imports its own
curated reflections. Migrations run forward only, so if a
release applied a migration, check [database recovery](../database-recovery.md)
before rolling back across it.

### Restore FIT data from a backup

Backups are `tar.gz` archives holding `auralogbook-fit.db`,
`private-media/`, and `dataprotection-keys/` together (archives taken before
#512 have no keys). Restore them as one set; archived keys are merged into the
live key ring so Spotify tokens protected by either stay readable:

```bash
archive=/var/backups/aura-fit/aura-fit-<stamp>.tar.gz
# The subshell stops at the first failed step without closing your terminal.
(
  set -e
  # Media-only archives (taken before the first deploy) have no database;
  # restoring one with --delete below would remove the live database.
  sudo tar -tzf "$archive" | grep -qx 'aura-fit/auralogbook-fit.db' \
    || { echo "$archive has no database; pick another archive." >&2; exit 1; }
  sudo systemctl stop aura-api
  # Extract first: the safety backup below can prune the oldest archive.
  sudo tar -C /tmp -xzf "$archive"
  sudo systemctl start aura-fit-backup   # keep the current state first
  sudo rsync -a --delete /tmp/aura-fit/ /var/lib/aura-fit/ --exclude import/ --exclude dataprotection-keys/
  # Merge, never replace, the key ring (#512): live keys may protect newer data.
  if [ -d /tmp/aura-fit/dataprotection-keys ]; then
    sudo rsync -a /tmp/aura-fit/dataprotection-keys/ /var/lib/aura-fit/dataprotection-keys/
  fi
  sudo chown -R aura:aura /var/lib/aura-fit && sudo rm -rf /tmp/aura-fit
  sudo systemctl start aura-api
)
```

Rehearse this once with synthetic FIT content (#475) and record that records,
ownership, and linked media survive.

### Off-host backups

After each successful backup, `aura-fit-offsite.service` uploads every archive
that hasn't been copied yet to a private OCI Object Storage bucket. A failed
upload is retried on the next run and never fails the backup or a deploy. Until
the setup below is done, the service is skipped. **Decided:** Object Storage
(owner, Dec 23 2026, [#482](https://github.com/GemsForge/aura-logbook-api/issues/482)).

```mermaid
flowchart LR
  T[Daily timer or deploy] --> B[aura-fit-backup] -->|on success| O[aura-fit-offsite]
  O -->|write-only PAR| S[(aura-fit-backups bucket)]
```

The host uses a write-only **pre-authenticated request** (PAR). Its URL is a
credential: it can add objects, but it can't list, read or delete them. Never
paste it into chat, issues, logs or commits.

**Set up (owner):**

1. In the OCI console's Object Storage **Buckets** page, create
   `aura-fit-backups` in the FIT host's region (US East, Ashburn): Standard
   tier, not public, versioning off.
2. In the bucket, add a time-bound **retention rule** of 30 days and leave it
   unlocked. It blocks overwriting or deleting recent copies. Never lock it: a
   locked rule can't be removed.
3. Under **Management → Pre-authenticated requests**, create one: target
   **Bucket**, access type **Permit object writes**, object listing off, and an
   expiration one year out. Oracle shows the URL only once. Set a reminder to
   renew it before it expires.
4. On a host bootstrapped before #482, copy `deploy/oci-fit` over and re-run
   `bootstrap-host.sh` ([step 2](#2-prepare-the-host)) to install the service.
   It also applies pending OS updates.
5. Store the URL on the host. The prompt hides what you paste:

   ```bash
   ssh -t aura-fit 'read -rsp "PAR URL: " u; echo; printf "%s\n" "$u" | sudo install -o root -g root -m 0600 /dev/stdin /etc/aura-api/offsite-backup.url; unset u'
   ```

6. Run it once and read the result, for example
   `Off-host copy finished: 14 uploaded, 0 failed.`:

   ```bash
   ssh aura-fit 'sudo systemctl start aura-fit-offsite; sudo journalctl -u aura-fit-offsite -n 20 --no-pager'
   ```

**Renew an expired PAR:** repeat steps 3, 5 and 6, then delete the old request in
the console. HTTP 401, 403 or 404 on every archive usually means it expired.

**Existing object conflicts:** HTTP 412 means an object with the same name
already exists. The write-only PAR cannot verify it, so the service leaves the
archive unrecorded and fails. Have the owner download and compare the object
with the local archive before resolving the conflict. The service never
overwrites the existing object.

**Restore from an off-host copy:** download the archive from the bucket in the
console, compare its `shasum -a 256` with the host's copy if that still exists,
copy it to `/var/backups/aura-fit/` on the host, then follow
[Restore FIT data from a backup](#restore-fit-data-from-a-backup).

**Storage use:** nothing deletes old copies automatically. FIT archives are
about 28 KB, far below the 20 GB Always Free allowance; check the bucket if the
media grows.

### FIT test clients (#475)

FIT has two synthetic accounts for exercising client and journal flows
without real data. Aura has no separate "client profile" model, so each test
client is an isolated user account:

| Client | Email | State after seeding |
| --- | --- | --- |
| Juniper (TEST) | `juniper.test@example.test` | Onboarding not done; 5 entries over the last week |
| Rowan (TEST) | `rowan.test@example.test` | Energy pathway onboarded; 14 entries over three weeks |

Names, emails, and journal text are fictional. Every seeded entry's comment
starts with `[FIT TEST]`. Passwords are random, generated on the host, and
stored only in `/etc/aura-api/fit-test-accounts.json` (root, `0600`). That file
uses the shape the developer toolbar expects, so its contents are also what the
Pages secret `AURA_DEV_TEST_CLIENTS_JSON` holds (see
[the developer toolbar](../development-toolbar.md)). No password is in the repository.

[`deploy/oci-fit/fit-test-clients.py`](../../deploy/oci-fit/fit-test-clients.py)
manages them through the API's normal register, onboarding, and mood endpoints
on the loopback address. Install it once, then run it on the host:

```bash
scp deploy/oci-fit/fit-test-clients.py aura-fit:/tmp/
ssh aura-fit 'sudo install -m 0755 /tmp/fit-test-clients.py /usr/local/sbin/aura-fit-test-clients'
```

| Task | Command (on the host) |
| --- | --- |
| Create accounts and sample records | `sudo aura-fit-test-clients seed` |
| Check accounts and record counts | `sudo aura-fit-test-clients status` |
| Remove both accounts and all their data | `sudo aura-fit-test-clients remove` |

- `seed` is idempotent. It registers a missing account and skips a client that
  already has `[FIT TEST]` entries. If the credentials file is missing, it
  creates one with new passwords; update the Pages secret afterwards.
- `remove` takes a FIT backup first, then deletes only the two
  `@example.test` users. Their entries, settings, and other rows go with them
  through the schema's `ON DELETE CASCADE` keys. It keeps the credentials file,
  so `seed` recreates the same sign-ins.
- To reset to the baseline, run `remove` and then `seed`.
- The script only targets the FIT host's loopback API and database. It is not
  part of the API, runs no startup seeding, and must never be run against
  Production.

## Known limits

- **No uptime guarantee.** Always Free has no SLA, and Oracle may reclaim
  instances that stay idle (very low CPU, network, and memory use over seven
  days). Keep backups and be ready to rebuild from this runbook.
- **Backups live on the same VM** until [off-host backups](#off-host-backups) are
  turned on. The off-host copies share the Oracle tenancy with the VM, so losing
  the account still loses both.
- **One API process.** SQLite has a single writer; do not run replicas.
- **Client IP.** Behind the Tunnel the API sees `127.0.0.1` as the caller, so
  per-IP throttling (for example password recovery) treats all callers as one
  until forwarded-header handling is added for the Tunnel.
