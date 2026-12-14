#!/bin/bash
# Run by cron on the server: if GitHub published a new finished build (branch render-deploy), deploy it.
# Needs no secrets: the server only pulls from the public repository.
cd /opt/primepipfx || exit 1
exec 9>/var/lock/ppfx-update.lock; flock -n 9 || exit 0
# Docker restart policies ignore unhealthy running containers. Confirm before restart.
APP=$(docker compose ps -q app)
if [ -n "$APP" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$APP" 2>/dev/null)" = unhealthy ]; then
  LAST=$(stat -c %Y /opt/ppfx-recovered 2>/dev/null || echo 0)
  if (( $(date +%s) - LAST > 900 )) && ! docker exec "$APP" curl -fsS --max-time 8 http://127.0.0.1:3000/api/health >/dev/null; then
    touch /opt/ppfx-recovered
    echo "$(date -u +%FT%TZ) recovering unhealthy app" >> /var/log/ppfx-update.log
    docker restart -t 20 "$APP" || exit 1
  fi
fi
REPO=$(git config --get remote.origin.url)
NEW=$(git ls-remote "$REPO" refs/heads/render-deploy | cut -f1)
[ -z "$NEW" ] && exit 0
OLD=$(cat /opt/ppfx-last 2>/dev/null)
[ "$NEW" = "$OLD" ] && exit 0
git pull --ff-only >/dev/null 2>&1
if bash deploy/prebuilt.sh >> /var/log/ppfx-update.log 2>&1; then echo "$NEW" > /opt/ppfx-last; echo "$(date -u +%FT%TZ) deployed $NEW" >> /var/log/ppfx-update.log; fi
