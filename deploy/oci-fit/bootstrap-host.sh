#!/usr/bin/env bash
# One-time (idempotent) preparation of an OCI host for the Aura API (#480, #507).
#
# Run on the VM from a copy of deploy/oci-fit:
#   sudo ./bootstrap-host.sh          # FIT host (default)
#   sudo ./bootstrap-host.sh prod     # Production host
#
# The environment name is recorded in /etc/aura-api/host-env and drives every
# per-environment name: data in /var/lib/aura-<env>, backups in
# /var/backups/aura-<env>, and the aura-<env>-backup service and timer.
# deploy-fit.sh and backup-fit.sh read the same file, so a host can never be
# deployed or backed up as the wrong environment. A host is one environment
# for life: re-running with a different name is refused.
# Target: Ubuntu 24.04 on an OCI Always Free VM, either VM.Standard.E2.1.Micro
# (x86_64, 1 GB) or VM.Standard.A1.Flex (arm64). deploy-fit.sh detects the
# architecture and publishes the matching build.
#
# What it does:
#   - adds a 2 GB swap file when the host has under 2 GB of memory and no swap
#     (keeps apt upgrades and the API from being OOM-killed on the 1 GB Micro)
#   - applies OS updates and enables unattended security upgrades
#   - installs sqlite3 (backups) and cloudflared (Cloudflare's apt repo)
#   - creates the unprivileged `aura` service user
#   - creates /opt/aura-api, /var/lib/aura-<env> (private-media, import,
#     dataprotection-keys), /var/backups/aura-<env>, /etc/aura-api with
#     least-privilege ownership
#   - installs the API unit and daily backup timer for <env>, plus the FIT
#     off-host copy service
#
# What it does NOT do (needs owner secrets or a release):
#   - write /etc/aura-api/aura-api.env (from aura-api.env.example for FIT,
#     aura-api.prod.env.example for Production)
#   - install the Tunnel token (`sudo cloudflared service install <token>`)
#   - turn on off-host copies: they are skipped until the owner stores a PAR URL
#     in /etc/aura-api/offsite-backup.url (#482)
#   - deploy or start the API (use deploy-fit.sh from a workstation)
# It never opens an inbound firewall port; the API is reached only via Tunnel.
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run with sudo." >&2
  exit 1
fi
case "$(uname -m)" in
  x86_64|aarch64) ;;
  *) echo "Unsupported architecture $(uname -m); expected x86_64 or aarch64." >&2; exit 1 ;;
esac

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

env_name="${1:-fit}"
case "$env_name" in
  fit) env_label=FIT ;;
  prod) env_label=Production ;;
  *) echo "Usage: sudo $0 [fit|prod]" >&2; exit 2 ;;
esac
name="aura-$env_name"
# Without a host-env file (hosts bootstrapped before #507, or a lost marker) the
# existing data directory says which environment the host is. Only a host with
# neither data directory is new and may take either environment.
if [[ -f /etc/aura-api/host-env ]]; then
  host_env="$(cat /etc/aura-api/host-env)"
elif [[ -d /var/lib/aura-fit && ! -d /var/lib/aura-prod ]]; then
  host_env=fit
elif [[ -d /var/lib/aura-prod && ! -d /var/lib/aura-fit ]]; then
  host_env=prod
else
  host_env=""
fi
if [[ -n "$host_env" && "$host_env" != fit && "$host_env" != prod ]]; then
  echo "Unexpected host environment '$host_env' in /etc/aura-api/host-env (expected fit or prod); fix the file first." >&2
  exit 1
fi
if [[ -z "$host_env" && -d /var/lib/aura-fit && -d /var/lib/aura-prod ]]; then
  echo "Both /var/lib/aura-fit and /var/lib/aura-prod exist; refusing to guess this host's environment." >&2
  exit 1
fi
if [[ -n "$host_env" && "$host_env" != "$env_name" ]]; then
  echo "This host is already '$host_env'; refusing to re-bootstrap it as '$env_name'." >&2
  exit 1
fi
export DEBIAN_FRONTEND=noninteractive

# Low-memory hosts (E2.1.Micro has 1 GB) need swap for apt and the .NET API.
mem_kb="$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)"
if (( mem_kb < 2097152 )) && [[ -z "$(swapon --show=NAME --noheadings)" ]]; then
  if [[ ! -f /swapfile ]]; then
    fallocate -l 2G /swapfile
    chmod 0600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo 'vm.swappiness=10' > /etc/sysctl.d/90-aura-swap.conf
  sysctl -q --system
fi

apt-get update
apt-get -y upgrade
apt-get -y install sqlite3 rsync curl ca-certificates unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades

# cloudflared from Cloudflare's signed apt repository.
if ! command -v cloudflared >/dev/null 2>&1; then
  install -d -m 0755 /usr/share/keyrings
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
  echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
    > /etc/apt/sources.list.d/cloudflared.list
  apt-get update
  apt-get -y install cloudflared
fi

# Service account with no login shell or home directory.
if ! id aura >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin aura
fi

# Releases are root-owned and read-only to the service.
install -d -o root -g root -m 0755 /opt/aura-api /opt/aura-api/releases
# Durable data: only the service user can read or write it. dataprotection-keys
# holds the API key ring (#512) that decrypts stored Spotify tokens.
install -d -o aura -g aura -m 0700 "/var/lib/$name" "/var/lib/$name/private-media" "/var/lib/$name/import" \
  "/var/lib/$name/dataprotection-keys"
install -d -o root -g root -m 0700 "/var/backups/$name" /etc/aura-api
# Holds only the environment name (no secret). Mode 0644, but /etc/aura-api is
# root-only, so it is read by the root-run deploy, backup, and test-client scripts.
echo "$env_name" > /etc/aura-api/host-env
chmod 0644 /etc/aura-api/host-env

# The unit files in this directory are written for FIT; render them for $env_name.
render() { sed -e "s#aura-fit#$name#g" -e "s#FIT#$env_label#g" "$1"; }
install -o root -g root -m 0755 "$here/backup-fit.sh" "/usr/local/sbin/$name-backup"
render "$here/aura-api.service" > /etc/systemd/system/aura-api.service
# Production off-host copies require a separate approval and installation.
if [[ "$env_name" == fit ]]; then
  install -o root -g root -m 0755 "$here/offsite-backup.sh" "/usr/local/sbin/$name-offsite"
  render "$here/aura-fit-backup.service" > "/etc/systemd/system/$name-backup.service"
  render "$here/aura-fit-offsite.service" > "/etc/systemd/system/$name-offsite.service"
  chmod 0644 "/etc/systemd/system/$name-offsite.service"
else
  render "$here/aura-fit-backup.service" | sed '/^OnSuccess=/d' > "/etc/systemd/system/$name-backup.service"
fi
render "$here/aura-fit-backup.timer" > "/etc/systemd/system/$name-backup.timer"
chmod 0644 /etc/systemd/system/aura-api.service "/etc/systemd/system/$name-backup.service" \
  "/etc/systemd/system/$name-backup.timer"

systemctl daemon-reload
systemctl enable aura-api.service
systemctl enable --now "$name-backup.timer"

env_example=aura-api.env.example
[[ "$env_name" == prod ]] && env_example=aura-api.prod.env.example
echo
echo "$env_label host prepared. Next:"
echo "  1. Fill /etc/aura-api/aura-api.env from $env_example (mode 0600)."
echo "  2. sudo cloudflared service install <tunnel-token>"
echo "  3. From your workstation: deploy/oci-fit/deploy-fit.sh <ssh-target> --env $env_name"
