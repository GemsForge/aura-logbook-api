#!/usr/bin/env bash
# Copy local Aura backup archives to OCI Object Storage (#482).
#
# Runs on the FIT OCI host as root from aura-fit-offsite.service, which systemd
# starts after each successful aura-<env>-backup.service. It is separate from
# backup-fit.sh so an upload problem never fails the local backup or blocks a
# deploy (deploy-fit.sh stops when the backup unit fails).
#
# Uploads go through a write-only, bucket-level pre-authenticated request (PAR):
# its URL can add objects but can't read, list or delete them. The URL is a
# credential. It is read from a root-only file and handed to curl on stdin, so
# it never shows in process arguments, and it is never printed.
#
# Every local archive not yet recorded as copied is uploaded, oldest first, so a
# failed run is caught up by the next one. The record is a dotfile beside the
# archives, <backup dir>/.offsite-uploaded; delete it to upload everything again.
#
# Environment overrides (used by Scripts/offsite-backup.test.mjs):
#   AURA_HOST_ENV_FILE       environment marker (/etc/aura-api/host-env)
#   AURA_OFFSITE_URL_FILE    PAR URL file       (/etc/aura-api/offsite-backup.url)
#   AURA_OFFSITE_BACKUP_DIR  archives to copy   (/var/backups/aura-<env>)
#
# Exit status: 0 when every archive is copied, 1 when any upload failed or the
# configuration is unusable.
set -euo pipefail
umask 077

host_env_file="${AURA_HOST_ENV_FILE:-/etc/aura-api/host-env}"
url_file="${AURA_OFFSITE_URL_FILE:-/etc/aura-api/offsite-backup.url}"

host_env="$(cat "$host_env_file" 2>/dev/null || true)"
case "$host_env" in
  fit) ;;
  *) echo "Off-host copies require a FIT host; check $host_env_file." >&2; exit 1 ;;
esac
name="aura-$host_env"
backup_dir="${AURA_OFFSITE_BACKUP_DIR:-/var/backups/$name}"
record="$backup_dir/.offsite-uploaded"

if [[ ! -f "$url_file" || -L "$url_file" || ! -r "$url_file" ]]; then
  echo "No PAR URL at $url_file; see \"Off-host backups\" in the host runbook." >&2
  exit 1
fi
# The service runs as root. Require a file owned by the executing user and
# reject any extra permissions, including write access for other users.
if [[ ! -O "$url_file" || -z "$(find "$url_file" \( -perm 0600 -o -perm 0400 \) -print)" ]]; then
  echo "$url_file must be owned by the service user and have mode 0600 or 0400." >&2
  exit 1
fi
url="$(tr -d '[:space:]' < "$url_file")"
url="${url%/}/"
# Pinning the bucket name to the environment keeps FIT and Production archives
# apart, and pinning Oracle's hosts stops a mistyped URL from receiving data.
url_pattern="^https://([a-z0-9]+\.)?objectstorage\.[a-z0-9-]+\.(oraclecloud|oci\.customer-oci)\.com/p/[A-Za-z0-9_-]+/n/[A-Za-z0-9_-]+/b/$name-backups/o/$"
if [[ ! "$url" =~ $url_pattern ]]; then
  echo "The URL in $url_file is not a bucket-level Object Storage PAR for $name-backups." >&2
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
touch "$record"

uploaded=0
failed=0
# Archive names are fixed-format timestamps, so the glob sorts oldest first.
for archive in "$backup_dir/$name"-*.tar.gz; do
  [[ -f "$archive" ]] || continue
  object="$(basename "$archive")"
  if grep -qxF "$object" "$record"; then continue; fi

  md5="$(openssl md5 -binary "$archive" | openssl base64)"
  : > "$work/headers"
  # Content-MD5 makes Object Storage reject a damaged upload. If-None-Match
  # keeps an existing copy. A 412 cannot prove its contents with a write-only
  # PAR, so leave it unrecorded for the owner to investigate.
  # curl can report HTTP 200 and still fail while receiving the response.
  # Only accept the status when the transfer itself completed successfully.
  if status="$(printf 'url = "%s%s"\n' "$url" "$object" | curl --config - \
    --silent --show-error --upload-file "$archive" \
    --header "Content-MD5: $md5" --header 'If-None-Match: *' \
    --header 'Content-Type: application/gzip' --header 'Expect:' \
    --retry 3 --connect-timeout 20 --max-time 600 \
    --dump-header "$work/headers" --output /dev/null --write-out '%{http_code}')"; then
    :
  else
    status=000
  fi

  stored_md5="$(tr -d '\r' < "$work/headers" | awk 'tolower($1) == "opc-content-md5:" {v = $2} END {print v}')"
  if [[ "$status" == 200 && ( -z "$stored_md5" || "$stored_md5" == "$md5" ) ]]; then
    echo "Copied $object"
    uploaded=$((uploaded + 1))
  elif [[ "$status" == 412 ]]; then
    echo "An unverified object already exists for $object; compare it with the local archive before resolving the copy." >&2
    failed=$((failed + 1))
    continue
  else
    echo "Upload of $object failed (HTTP $status). It will be retried on the next run." >&2
    failed=$((failed + 1))
    continue
  fi
  echo "$object" >> "$record"
done

# Forget archives that local retention has removed, so the record stays small.
while IFS= read -r object; do
  if [[ -f "$backup_dir/$object" ]]; then echo "$object"; fi
done < "$record" > "$work/record"
cat "$work/record" > "$record"

echo "Off-host copy finished: $uploaded uploaded, $failed failed."
if ((failed)); then
  echo "HTTP 401, 403 or 404 on every archive usually means the PAR expired or was deleted." >&2
  exit 1
fi
