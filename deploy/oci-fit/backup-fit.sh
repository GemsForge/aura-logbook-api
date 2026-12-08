#!/usr/bin/env bash
# Back up the Aura database, private media, and Data Protection keys as one
# recovery set (#482, #507, #512).
#
# Runs on an OCI host as root (from aura-<env>-backup.timer or before a
# deploy). <env> comes from /etc/aura-api/host-env; without it (hosts
# bootstrapped before #507, or a lost marker) it is inferred from the single
# /var/lib/aura-<env> directory present, and the backup fails if that is
# ambiguous. Uses SQLite's online backup API, so the API can keep running, then
# archives the snapshot together with the private-media directory so journal
# rows and their linked photos always restore together, plus the
# dataprotection-keys directory so stored Spotify tokens stay decryptable.
#
# Environment overrides (defaults match the host's aura-api env example):
#   AURA_FIT_DATA_DIR   durable data directory   (/var/lib/aura-<env>)
#   AURA_FIT_BACKUP_DIR archive destination      (/var/backups/aura-<env>)
#   AURA_FIT_KEEP       number of archives kept  (14)
#
# Output: <backup dir>/aura-<env>-<UTC timestamp>.tar.gz (mode 0600). The
# archive holds private journal content: keep it off public storage.
set -euo pipefail
umask 077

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
  echo "Cannot tell this host environment (no /etc/aura-api/host-env); re-run bootstrap-host.sh." >&2
  exit 1
fi
# A mistyped marker would point every path at a directory that does not exist.
case "$host_env" in
  fit|prod) ;;
  *) echo "Unexpected host environment '$host_env' in /etc/aura-api/host-env (expected fit or prod)." >&2; exit 1 ;;
esac
env_name="$host_env"
name="aura-$env_name"
data_dir="${AURA_FIT_DATA_DIR:-/var/lib/$name}"
backup_dir="${AURA_FIT_BACKUP_DIR:-/var/backups/$name}"
keep="${AURA_FIT_KEEP:-14}"
db_file="$data_dir/auralogbook-$env_name.db"
media_dir="$data_dir/private-media"
keys_dir="$data_dir/dataprotection-keys"

if ! [[ "$keep" =~ ^[1-9][0-9]*$ ]]; then
  echo "AURA_FIT_KEEP must be a positive integer" >&2
  exit 2
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$backup_dir" "$work/$name"

if [[ -f "$db_file" ]]; then
  # .backup takes a consistent snapshot even while the API is writing.
  sqlite3 "$db_file" ".backup '$work/$name/auralogbook-$env_name.db'"
  integrity="$(sqlite3 "$work/$name/auralogbook-$env_name.db" 'PRAGMA integrity_check;')"
  if [[ "$integrity" != "ok" ]]; then
    echo "Backup snapshot failed integrity_check; keeping previous archives." >&2
    exit 1
  fi
elif [[ -z "${AURA_FIT_DATA_DIR:-}" && -e /opt/aura-api/current ]]; then
  # A release has been deployed, so the host database should exist. Fail before
  # the retention step: media-only archives would otherwise rotate out real
  # backups. Skipped when AURA_FIT_DATA_DIR points at another directory (drills).
  echo "No database at $db_file but a release is deployed; check the data path. Keeping previous archives." >&2
  exit 1
else
  # A brand-new host has no database until the API's first start.
  echo "No database at $db_file yet; archiving media only."
fi

if [[ -d "$media_dir" ]]; then
  cp -a "$media_dir" "$work/$name/private-media"
fi
# Key ring XML is small and append-only; without it a restored database's
# protected Spotify tokens cannot be read on a rebuilt host (#512).
if [[ -d "$keys_dir" ]]; then
  cp -a "$keys_dir" "$work/$name/dataprotection-keys"
fi

archive="$backup_dir/$name-$stamp.tar.gz"
tar -C "$work" -czf "$archive" "$name"
echo "Wrote $archive"

# Retention: newest $keep archives stay; older ones are removed.
# Archive names are fixed-format timestamps (no spaces), so line splitting is safe.
pruned=0
while IFS= read -r stale; do
  rm -f -- "$stale"
  pruned=$((pruned + 1))
done < <(ls -1t "$backup_dir"/"$name"-*.tar.gz 2>/dev/null | tail -n +"$((keep + 1))")
if ((pruned)); then
  echo "Pruned $pruned old archive(s)."
fi
