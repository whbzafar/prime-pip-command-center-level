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
# A single-file bind can retain an older inode across updates.
docker compose exec -T caddy caddy reload --config - --adapter caddyfile < deploy/Caddyfile
for attempt in {1..45}; do
  if docker compose exec -T app curl -fsS --max-time 3 http://127.0.0.1:3000/api/health >/dev/null; then
    break
  fi
  if [ "$attempt" = 45 ]; then echo "App did not become ready"; exit 1; fi
  sleep 2
done
# Only the public shell crosses into Caddy. Never copy dist/server.cjs or data.
# Keep recent lazy-loaded JS for tabs open during rollout.
PROXY=$(docker compose ps -q caddy)
docker exec "$PROXY" mkdir -p /data/prime-public/assets
docker cp "$BUNDLE/dist/assets/." "$PROXY:/data/prime-public/assets/"
for file in index.html version.json; do
  docker cp "$BUNDLE/dist/$file" "$PROXY:/data/prime-public/$file.next"
  docker exec "$PROXY" mv "/data/prime-public/$file.next" "/data/prime-public/$file"
done
docker exec "$PROXY" find /data/prime-public/assets -type f -mtime +14 -delete
docker image prune -f >/dev/null 2>&1 || true
