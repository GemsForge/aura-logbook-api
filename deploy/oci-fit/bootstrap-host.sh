#!/usr/bin/env bash
# One-time (idempotent) preparation of the OCI FIT host for the Aura API (#480).
#
# Run on the VM from a copy of deploy/oci-fit:  sudo ./bootstrap-host.sh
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
#   - creates /opt/aura-api, /var/lib/aura-fit, /var/backups/aura-fit,
#     /etc/aura-api with least-privilege ownership
#   - installs the API unit and the daily backup timer
#
# What it does NOT do (needs owner secrets or a release):
#   - write /etc/aura-api/aura-api.env (copy from aura-api.env.example)
#   - install the Tunnel token (`sudo cloudflared service install <token>`)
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
# Durable FIT data: only the service user can read or write it.
install -d -o aura -g aura -m 0700 /var/lib/aura-fit /var/lib/aura-fit/private-media /var/lib/aura-fit/import
install -d -o root -g root -m 0700 /var/backups/aura-fit /etc/aura-api

install -o root -g root -m 0755 "$here/backup-fit.sh" /usr/local/sbin/aura-fit-backup
install -o root -g root -m 0644 "$here/aura-api.service" /etc/systemd/system/aura-api.service
install -o root -g root -m 0644 "$here/aura-fit-backup.service" /etc/systemd/system/aura-fit-backup.service
install -o root -g root -m 0644 "$here/aura-fit-backup.timer" /etc/systemd/system/aura-fit-backup.timer

systemctl daemon-reload
systemctl enable aura-api.service
systemctl enable --now aura-fit-backup.timer

echo
echo "Host prepared. Next:"
echo "  1. Fill /etc/aura-api/aura-api.env from aura-api.env.example (mode 0600)."
echo "  2. sudo cloudflared service install <tunnel-token>"
echo "  3. From your workstation: deploy/oci-fit/deploy-fit.sh <ssh-target>"
