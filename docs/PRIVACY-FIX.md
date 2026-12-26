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

## Data feeds (repository is now private)
`server/util/privateRepo.ts` signs the server's requests to this repository.
To switch it on, create a fine-grained token (this repository only, Contents:
read-only) and set it as `PPFX_DATA_TOKEN` on every host, then merge and deploy.

Not covered: `scripts/history/*.py` (archive backfill) still reads release files
without a token. Scheduled workflows now use the private Actions minute allowance.
