#!/bin/bash
# Local recovery copy of the running Compose app's persistent data only.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mkdir -p backups
exec 9>backups/.backup.lock
flock -n 9 || { echo 'Another backup is running' >&2; exit 1; }

app=$(docker compose ps -q app)
[[ -n "$app" && "$app" != *$'\n'* ]] || { echo 'Expected one running app' >&2; exit 1; }
mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Type}}{{end}}{{end}}' "$app")
[[ "$mount" == volume || "$mount" == bind ]] || { echo 'Missing persistent app data mount' >&2; exit 1; }
# Leave headroom for the site and never delete good archives to make room.
available=$(df -Pk backups | awk 'NR==2 {print $4}')
used=$(docker exec "$app" du -sk /app/data | awk 'NR==1 {print $1}')
[[ "$used" =~ ^[0-9]+$ && "$available" =~ ^[0-9]+$ ]] && ((available > used + 1048576)) ||
  { echo 'Insufficient disk headroom for a safe backup' >&2; exit 1; }
tmp=$(mktemp backups/.pending.XXXXXXXX)
trap 'rm -f -- "$tmp"' EXIT
docker exec "$app" tar -cf - -C /app/data . | nice -n 15 gzip -1 > "$tmp"
# Read every compressed byte and require a nonempty regular file.
gzip -dc "$tmp" | tar -tvf - | awk '$1 ~ /^-/ && $3 > 0 {found=1} END {exit !found}' ||
  { echo 'Empty or corrupt backup' >&2; exit 1; }
mv -f -- "$tmp" "backups/data-$(date +%F).tgz"
# Rotate only dated archives, after a successful verification and atomic rename.
shopt -s nullglob
archives=(backups/data-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].tgz)
for ((i=0; i<${#archives[@]}-14; i++)); do rm -f -- "${archives[i]}"; done
echo "Verified local app volume backup $(date -u +%FT%TZ)"
