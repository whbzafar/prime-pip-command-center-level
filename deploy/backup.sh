#!/bin/sh
# Nightly copy of the app data (keeps 14 days). Run by cron, installed by setup-vm.sh.
set -e; cd "$(dirname "$0")/.."; mkdir -p backups
docker run --rm -v "$(basename "$PWD")_appdata:/d:ro" -v "$PWD/backups:/b" alpine tar czf "/b/data-$(date +%F).tgz" -C /d .
ls -1t backups/data-*.tgz | tail -n +15 | xargs -r rm -f
