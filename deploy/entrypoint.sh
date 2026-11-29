#!/bin/sh
# First start: copy the seed data into the persistent volume without overwriting anything that already exists.
cp -rn /app/seed-data/. /app/data/ 2>/dev/null || true
exec "$@"
