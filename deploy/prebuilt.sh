#!/bin/bash
# Update the server from the finished bundle that GitHub builds (branch render-deploy). Safe for 1 GB machines.
set -e
cd /opt/primepipfx
BUNDLE=/opt/ppfx-bundle
REPO=$(git config --get remote.origin.url)
rm -rf "$BUNDLE"
git clone --depth 1 -b render-deploy "$REPO" "$BUNDLE"
cp deploy/entrypoint.sh "$BUNDLE/entrypoint.sh"
cp scripts/verify-pdf-build.cjs "$BUNDLE/verify-pdf-build.cjs"
cp Dockerfile.prebuilt "$BUNDLE/Dockerfile"
docker compose -f docker-compose.yml -f docker-compose.prebuilt.yml up -d --build
docker image prune -f >/dev/null 2>&1 || true
