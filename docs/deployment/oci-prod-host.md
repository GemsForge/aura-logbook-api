# OCI Production API host

Production runs the same way as FIT ([OCI FIT host runbook](oci-fit-host.md)),
on its own Always Free VM, Tunnel, Access apps, database, and secrets
([#507](https://github.com/GemsForge/aura-logbook-api/issues/507)). This page
lists only what differs; follow the FIT runbook for the shared steps and
operations, adding `--env prod` wherever a script takes it.

Public and home IP addresses, OCIDs, and secrets are intentionally not stored
here; look them up in the OCI console or Cloudflare dashboard.

## Rules that differ from FIT

- **Environment marker.** `sudo ./bootstrap-host.sh prod` writes `prod` to
  `/etc/aura-api/host-env`. Every per-environment name follows from it:
  `/var/lib/aura-prod`, `/var/backups/aura-prod`, `aura-prod-backup.{service,timer}`,
  `/usr/local/sbin/aura-prod-backup`. A host cannot be re-bootstrapped as the
  other environment.
- **Deploys.** `deploy/oci-fit/deploy-fit.sh aura-prod --env prod` runs only
  from a clean checkout of `origin/master`, and the host refuses any `--env`
  that does not match its marker. Rollback is
  `deploy/oci-fit/deploy-fit.sh aura-prod --env prod --rollback`.
- **Runtime check.** The API bundles the .NET runtime of the SDK that builds it.
  After building and before uploading, a Production deploy compares that runtime
  with Microsoft's newest security release and stops if it is older, or if the
  check can't run. Install the SDK version it names, then run the deploy again.
  *Example:* SDK 10.0.404 bundles 10.0.15, so the deploy asks for SDK 10.0.405.
  FIT only warns, and a rollback is never checked (#598).
- **Settings.** Fill `/etc/aura-api/aura-api.env` from
  [`aura-api.prod.env.example`](../../deploy/oci-fit/aura-api.prod.env.example):
  `ASPNETCORE_ENVIRONMENT=Production`, database
  `/var/lib/aura-prod/auralogbook-prod.db`, CORS origin
  `https://aura.gemsforge.com`, and a new `Jwt__Key` generated on the host.
  The API refuses to start in Production with a DEV or FIT database file.
- **No test data.** Production starts with an empty database. Test clients
  are FIT-only: `fit-test-clients.py` refuses to run on a host marked `prod`,
  and the Production Pages build does not enable the developer toolbar.
- **Operations.** The FIT runbook's backup and restore commands name
  `aura-fit` paths; on Production use these instead:

  | Task | Command (on `aura-prod`) |
  | --- | --- |
  | Backup now | `sudo systemctl start aura-prod-backup` |
  | List backups | `sudo ls -lh /var/backups/aura-prod` |
  | Last backup result | `systemctl status aura-prod-backup --no-pager` (failures are not alerted yet; #451) |
  | Roll back code | `deploy/oci-fit/deploy-fit.sh aura-prod --env prod --rollback` (from a workstation) |

  Restore data (database, media, and Data Protection keys as one set; keys
  are merged, never deleted):

  ```bash
  archive=/var/backups/aura-prod/aura-prod-<stamp>.tar.gz
  # The subshell stops at the first failed step without closing your terminal.
  (
    set -e
    # Media-only archives (taken before the first deploy) have no database;
    # restoring one with --delete below would remove the live database.
    sudo tar -tzf "$archive" | grep -qx 'aura-prod/auralogbook-prod.db' \
      || { echo "$archive has no database; pick another archive." >&2; exit 1; }
    sudo systemctl stop aura-api
    # Extract first: the safety backup below can prune the oldest archive.
    sudo tar -C /tmp -xzf "$archive"
    sudo systemctl start aura-prod-backup   # keep the current state first
    sudo rsync -a --delete /tmp/aura-prod/ /var/lib/aura-prod/ --exclude import/ --exclude dataprotection-keys/
    # Merge, never replace, the key ring (#512): live keys may protect newer data.
    if [ -d /tmp/aura-prod/dataprotection-keys ]; then
      sudo rsync -a /tmp/aura-prod/dataprotection-keys/ /var/lib/aura-prod/dataprotection-keys/
    fi
    sudo chown -R aura:aura /var/lib/aura-prod && sudo rm -rf /tmp/aura-prod
    sudo systemctl start aura-api
  )
  ```
- **Health check.** `/health/database` returns only `{"status":"healthy"}` in
  Production (no environment name or migration count).
- **Access.** Until Google sign-in is approved
  ([#476](https://github.com/GemsForge/aura-logbook-api/issues/476)), the UI at
  `aura.gemsforge.com` is limited to the owner's email by Cloudflare Access,
  and the API hostname admits only the Production Pages service token.
  **Aura Production UI certificate validation** bypasses Access only on
  `aura.gemsforge.com/.well-known/acme-challenge/*` so Pages can renew the
  certificate; see the matching FIT note in the
  [FIT runbook](oci-fit-host.md) (narrowed from `/.well-known/*` on Dec 13 2026).

## Recovery rehearsals

Rehearse rollback and restore after any change to the deploy, backup, or
restore steps. Record Production rehearsals here and FIT rehearsals in the
[FIT runbook](oci-fit-host.md#restore-fit-data-from-a-backup).

- **Code rollback.** A rollback starts the previous release against the live
  database: on startup it applies that release's migrations and, when
  `Database:ImportReflectionsOnStartup` is on (the default), re-imports its
  curated reflections. Rehearse it on Production only when the previous
  release has the same migrations and curated content as the current one;
  otherwise rehearse it on FIT.
- **Data restore.** Rehearse on FIT (or a scratch copy of the data), never on
  Production once it holds user data: a restore overwrites everything written
  since the archive. Fingerprint the data right after the backup (a SHA-256 of
  the database's logical dump, the per-table row counts, and a SHA-256 over
  the sorted per-file hashes of the media folder), then change some database or media content, restore, and expect the
  fingerprint to match the one taken after the backup. Key files are merged,
  never removed, so keys added after the backup remain; check only that every
  archived key file is still present and unchanged.

| Date | Release | Rehearsal | Result |
| --- | --- | --- | --- |
| 2026-12-08 | `1f670c8` | Code rollback: `--rollback` to `2bca577`, then `--rollback` again | Pass. Both switches were healthy; the first was timed at 7.5 s with 0 restarts (the second was not timed). `2bca577` predates key persistence (#512), so it used an in-memory key ring while active; `1f670c8` reloaded the persisted key. The public API still returned 403 without the service token. |
| 2026-12-08 | `1f670c8` | Data restore: fresh backup, then the restore block above, run unchanged | Pass. The fingerprint was identical before and after (30 tables, 39 migrations, reference data only, no users, one key, no media). The API was healthy, and the safety backup was written. Run on Production before it held user data; the archive equalled the live data, so this proves the steps run cleanly, not that a restore replaces changed data. |

## Current Production host

| Item | Value |
| --- | --- |
| Tenancy / region | Same OCI tenancy as FIT, US East (Ashburn), AD-2 |
| Instance | `aura-prod`, launched 2026-12-07 |
| Shape | `VM.Standard.E2.1.Micro` (Always Free, x86_64, 1 GB); Ampere A1 was out of capacity |
| Image | Canonical Ubuntu 24.04 (24.04.5 LTS) |
| Network | FIT's VCN and public subnet; same security list (since #516 no SSH ingress; ICMP only) |
| SSH | `ubuntu` via alias `aura-prod`, dedicated key `~/.ssh/aura_prod_ed25519` (comment `aura-prod-oci`); through Cloudflare Tunnel at `aura-ssh-prod.gemsforge.com` ([SSH access](oci-ssh-access.md)) |

Both hosts share one security list. SSH reaches them only through their
Cloudflare Tunnels behind Access, so the operator's IP no longer matters; see
[SSH access](oci-ssh-access.md) for setup and the break-glass procedure.
