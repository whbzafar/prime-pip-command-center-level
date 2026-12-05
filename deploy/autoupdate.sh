#!/bin/bash
# Run by cron on the server: if GitHub published a new finished build (branch render-deploy), deploy it.
# Needs no secrets: the server only pulls from the public repository.
cd /opt/primepipfx || exit 1
exec 9>/var/lock/ppfx-update.lock; flock -n 9 || exit 0
REPO=$(git config --get remote.origin.url)
NEW=$(git ls-remote "$REPO" refs/heads/render-deploy | cut -f1)
[ -z "$NEW" ] && exit 0
OLD=$(cat /opt/ppfx-last 2>/dev/null)
[ "$NEW" = "$OLD" ] && exit 0
git pull --ff-only >/dev/null 2>&1
if bash deploy/prebuilt.sh >> /var/log/ppfx-update.log 2>&1; then echo "$NEW" > /opt/ppfx-last; echo "$(date -u +%FT%TZ) deployed $NEW" >> /var/log/ppfx-update.log; fi
