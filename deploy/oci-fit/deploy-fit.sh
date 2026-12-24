#!/usr/bin/env bash
# Publish the Aura API to an OCI host, or roll back to the previous release (#480, #507).
#
# Usage (from the repository root on a workstation with the .NET SDK, Node and SSH access):
#   deploy/oci-fit/deploy-fit.sh <ssh-target> [--env fit|prod]              # build, upload, switch, verify
#   deploy/oci-fit/deploy-fit.sh <ssh-target> [--env fit|prod] --rollback   # switch back to the previous release
#
# --env (default fit) names the environment you expect the host to be. The
# host's own /etc/aura-api/host-env (written by bootstrap-host.sh) must match,
# so a FIT build can never land on the Production host or the reverse.
# A Production deploy also requires a clean working tree whose HEAD is
# origin/master: Production only runs reviewed, merged code.
# It also refuses a build whose bundled .NET runtime misses a security release
# (Scripts/check-dotnet-runtime.mjs, needs Node); update the SDK it names and rerun.
#
# <ssh-target> is e.g. ubuntu@<vm-address> or an ~/.ssh/config alias; no host
# addresses or credentials live in this repository. The remote user needs sudo.
# The aura-fit / aura-prod aliases reach the hosts through Cloudflare Tunnel
# (ProxyCommand cloudflared access ssh); ssh and scp here need no changes
# (docs/deployment/oci-ssh-access.md, #516).
#
# Release layout on the host:
#   /opt/aura-api/releases/<git-sha>[-dirty]-<UTC stamp>/   self-contained linux-x64 or linux-arm64 output
#   /opt/aura-api/current  -> active release
#   /opt/aura-api/previous -> release that was active before the last switch
#
# A deploy backs up the host's data first, switches `current` atomically, restarts the
# API, and polls the loopback /health/database route. If the API does not
# become healthy, the script switches back to the previous release and exits
# non-zero. Data is never restored automatically; see docs/deployment/oci-fit-host.md.
set -euo pipefail

usage() { echo "Usage: $0 <ssh-target> [--env fit|prod] [--rollback]" >&2; exit 2; }
target="${1:-}"
[[ -n "$target" && "$target" != -* ]] || usage
shift
mode=deploy
env_name=fit
while (($#)); do
  case "$1" in
    --rollback) mode=--rollback; shift ;;
    --env) [[ $# -ge 2 ]] || usage; env_name="$2"; shift 2 ;;
    *) usage ;;
  esac
done
[[ "$env_name" == fit || "$env_name" == prod ]] || usage

# Runs on the host as root. $1 = action (deploy|rollback), $2 = expected
# environment, $3 = release id (deploy only).
remote_script='
set -euo pipefail
action="$1"; expected="$2"; release="${3:-}"
# Without a host-env file (hosts bootstrapped before #507, or a lost marker) the
# environment is inferred from the single data directory present; otherwise refuse.
if [[ -f /etc/aura-api/host-env ]]; then
  host_env="$(cat /etc/aura-api/host-env)"
elif [[ -d /var/lib/aura-fit && ! -d /var/lib/aura-prod ]]; then
  host_env=fit
elif [[ -d /var/lib/aura-prod && ! -d /var/lib/aura-fit ]]; then
  host_env=prod
else
  host_env=""
fi
if [[ -z "$host_env" ]]; then
  echo "Refusing: cannot tell this host environment (no /etc/aura-api/host-env). Re-run bootstrap-host.sh." >&2
  rm -f "/tmp/aura-api-$release.tar.gz"
  exit 1
fi
if [[ "$host_env" != fit && "$host_env" != prod ]]; then
  echo "Refusing: unexpected host environment \"$host_env\" in /etc/aura-api/host-env (expected fit or prod)." >&2
  rm -f "/tmp/aura-api-$release.tar.gz"
  exit 1
fi
if [[ "$host_env" != "$expected" ]]; then
  echo "Refusing: this host is \"$host_env\" but --env $expected was requested." >&2
  rm -f "/tmp/aura-api-$release.tar.gz"
  exit 1
fi
root=/opt/aura-api
health() {
  for _ in $(seq 1 30); do
    # -fs, not -fsS: connection refusals while the API starts are expected, not errors.
    if curl -fs --max-time 3 http://127.0.0.1:5082/health/database >/dev/null; then return 0; fi
    sleep 2
  done
  return 1
}
switch_to() { ln -sfn "$1" "$root/current.tmp" && mv -T "$root/current.tmp" "$root/current"; }

if [[ "$action" == rollback ]]; then
  prev="$(readlink -e "$root/previous" 2>/dev/null || true)"
  [[ -n "$prev" && -d "$prev" ]] || { echo "No previous release recorded." >&2; exit 1; }
  # -e: a missing `current` yields "", so `previous` never points at the `current` link itself.
  cur="$(readlink -e "$root/current" 2>/dev/null || true)"
  switch_to "$prev"
  [[ -n "$cur" ]] && ln -sfn "$cur" "$root/previous"
  systemctl restart aura-api
  health && echo "Rolled back to $(basename "$prev")." || { echo "Rolled-back release is not healthy; check: journalctl -u aura-api" >&2; exit 1; }
  exit 0
fi

[[ -f /etc/aura-api/aura-api.env ]] || { echo "Missing /etc/aura-api/aura-api.env" >&2; exit 1; }

# Back up before touching /opt/aura-api, so a failed backup leaves nothing behind.
if ! systemctl start "aura-$host_env-backup.service"; then
  rm -f "/tmp/aura-api-$release.tar.gz"
  echo "Pre-deploy backup failed; nothing was changed. Inspect: sudo journalctl -u aura-$host_env-backup -n 50" >&2
  exit 1
fi

dest="$root/releases/$release"
mkdir -p "$dest"
tar -C "$dest" -xzf "/tmp/aura-api-$release.tar.gz"
rm -f "/tmp/aura-api-$release.tar.gz"
chown -R root:root "$dest"; chmod -R go-w "$dest"; chmod 0755 "$dest/AuraLogbook.Api"

# readlink -e (not -f) so a first deploy, with no `current` link yet, records no
# previous release instead of a self-referencing path.
old="$(readlink -e "$root/current" 2>/dev/null || true)"
switch_to "$dest"
systemctl restart aura-api

if health; then
  echo "Release $release is healthy."
  # Record `previous` only after the new release is healthy, so a failed deploy
  # leaves the existing rollback target untouched.
  if [[ -n "$old" ]]; then ln -sfn "$old" "$root/previous"; fi
  # Keep the five newest releases plus whatever current/previous point to.
  keep_cur="$(readlink -f "$root/current")"; keep_prev="$(readlink -e "$root/previous" 2>/dev/null || true)"
  ls -1dt "$root"/releases/*/ | tail -n +6 | while read -r dir; do
    dir="${dir%/}"
    [[ "$dir" == "$keep_cur" || "$dir" == "$keep_prev" ]] || rm -rf -- "$dir"
  done
  exit 0
fi

echo "Release $release failed its health check." >&2
if [[ -n "$old" ]]; then
  switch_to "$old"; systemctl restart aura-api
  health && echo "Restored previous release $(basename "$old")." >&2
else
  # First deploy: nothing to restore. Stop the service rather than leave systemd
  # crash-looping the broken build, and drop the `current` link to it.
  systemctl stop aura-api
  rm -f "$root/current"
  echo "No earlier release; aura-api is stopped." >&2
fi
# The failed release is no longer referenced; remove it so it does not count
# toward the kept releases. Its logs stay in the journal.
rm -rf -- "$dest"
echo "Inspect: sudo journalctl -u aura-api -n 200" >&2
exit 1
'

if [[ "$mode" == "--rollback" ]]; then
  ssh "$target" "sudo bash -s -- rollback $env_name" <<<"$remote_script"
  exit $?
fi

repo_root="$(git rev-parse --show-toplevel)"
if [[ "$env_name" == prod ]]; then
  git -C "$repo_root" fetch -q origin master
  if [[ -n "$(git -C "$repo_root" status --porcelain)" ]]; then
    echo "Production deploys need a clean working tree." >&2; exit 1
  fi
  if [[ "$(git -C "$repo_root" rev-parse HEAD)" != "$(git -C "$repo_root" rev-parse origin/master)" ]]; then
    echo "Production deploys must run from origin/master (check out origin/master first)." >&2; exit 1
  fi
fi
sha="$(git -C "$repo_root" rev-parse --short HEAD)"
if [[ -n "$(git -C "$repo_root" status --porcelain -- AuraLogbook.Api)" ]]; then
  sha="$sha-dirty"
  echo "Warning: AuraLogbook.Api has uncommitted changes; release is marked -dirty." >&2
fi
release="$sha-$(date -u +%Y%m%dT%H%M%SZ)"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Match the host CPU: E2.1.Micro is x86_64, A1.Flex is aarch64.
host_arch="$(ssh "$target" uname -m)"
case "$host_arch" in
  x86_64) rid=linux-x64 ;;
  aarch64) rid=linux-arm64 ;;
  *) echo "Unsupported host architecture: $host_arch" >&2; exit 1 ;;
esac
echo "Publishing $rid for $host_arch host."

# Self-contained so the host needs no .NET runtime; rebuild to pick up runtime patches.
dotnet publish "$repo_root/AuraLogbook.Api/AuraLogbook.Api.csproj" \
  -c Release -r "$rid" --self-contained true -o "$work/publish" --nologo
# Nothing has reached the host yet. Production stops here if the SDK bundled a runtime with
# missing security fixes, or if that can't be checked; FIT only warns (#598).
node "$repo_root/Scripts/check-dotnet-runtime.mjs" "$work/publish/AuraLogbook.Api.runtimeconfig.json" --env "$env_name"
# macOS tar otherwise adds AppleDouble `._*` files; `._0NN_*.sql` would match the
# migrator's *.sql scan and be executed as SQL, hanging startup. Never ship them.
# --no-xattrs keeps macOS metadata (e.g. com.apple.provenance) out of the archive;
# GNU tar on the host otherwise warns about each LIBARCHIVE.xattr header.
COPYFILE_DISABLE=1 tar -C "$work/publish" --exclude '._*' --no-xattrs -czf "$work/aura-api-$release.tar.gz" .

scp -q "$work/aura-api-$release.tar.gz" "$target:/tmp/"
ssh "$target" "sudo bash -s -- deploy $env_name '$release'" <<<"$remote_script"
