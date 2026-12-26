# Privacy fix (26 Dec 2026)

This branch stops tracking `data/users.json`, `data/sessions.json` and
`data/private_messages.json`, and adds a proprietary LICENSE.

## Before merging
- Back up the three files.
- Confirm accounts are stored in Redis (Upstash) or the sealed store. If they
  exist only in `data/users.json`, a deploy without it loses those accounts.

## Still to do
- The files remain in Git history (branches, tags, pull requests).
- Change the admin password, clear sessions, have members reset passwords.
- Without Redis, login records go to a public kvdb.io bucket. Connect Upstash.

## Data feeds broken by making the repository private
These read from this repository without authentication:
- server/macro/sources/{seriesBackup,snapshot,supplemental,tvCalendar,yields}.ts
  (branches yields-data, fundamentals-data, calendar-data)
- server/routes/commandCenter.ts, server/routes/levelPushRoutes.ts,
  scripts/sbt-hourly.ts (release sbt-levels)
- server/history/archive.ts, scripts/history/*.py (releases hist-*)

Plan: publish only market data and the jobs that build it to a new public
repository, then point the URLs above at it.
