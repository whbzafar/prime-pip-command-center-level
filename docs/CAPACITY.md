# PrimePipFX capacity and recovery

## Before importing the next dataset

1. Record current free space, the size of the app volume and its backup folder, and the mean daily change over seven days. Check both bytes and inodes with `df -h` and `df -i`. Include Docker images, logs, and 14 local backups in the forecast. Raise an alert if free space falls below 25% or the measured growth leaves less than 30 days of headroom. Pause large imports until there is space for the expanded data, a rollback copy and the next backup.
2. Keep the current VM serving traffic. A second machine requires an ARM build test, a verified restore and a cutover plan. Do not run two schedulers, WhatsApp senders or trade scanners during staging. Disable external side effects and use isolated storage and credentials.
3. On an isolated copy, run `bash scripts/test-volume-backup.sh` and `node --test scripts/chart-capacity.test.mjs`. These use fixtures. They cannot prove host performance or production recovery.

## What is protected

The TV history cache stores at most 90,000 candles on hosts up to 768 MiB, 180,000 up to 1,536 MiB and 600,000 above that, with a second limit of 300 keys. A popular window stays hot when cold pairs rotate. Eviction only affects volatile cache entries. This is not a bound on total memory, pending downloads or the Pine engine. A cache miss still depends on the feed.

The backup job reads the running Compose app's /app/data mount. Run `sudo bash deploy/backup.sh` from the repository and verify cron output. A failed run exits nonzero. Monitor the latest successful backup age externally and alert after 26 hours. The script verifies archive readability and nonempty file content. It does not establish transactional consistency across files. For databases use native consistent backups. This job excludes external databases, host secrets, and Caddy configuration. Back those up separately. A local copy does not protect against loss of the VM.

## Off-host recovery before expanding

Use an independent encrypted backup repository with separate credentials. [Restic](https://github.com/restic/restic) supports this. Configure RESTIC_REPOSITORY and RESTIC_PASSWORD_FILE outside source control, keep the recovery password separately and confirm storage and transfer costs. Initialize an empty destination once. After a verified local backup, copy the latest archive using restic backup with the archive path. A growing archive set can be expensive, so prefer consistent uncompressed snapshots for large datasets. Set a retention policy only after a restore test.

Weekly, run `restic check`. Rotate `restic check --read-data-subset=1/4` through 4/4 over four weeks to verify stored bytes. Monthly, restore a specific snapshot to a new isolated directory. Validate the archive, sign-in, student permissions, drawings, and SBT access with test accounts on a detached staging system. Record recovery time and newest recoverable timestamp. Never restore over production as a test. See [restic verification](https://restic.readthedocs.io/en/stable/045_working_with_repos.html).

## Release benchmark

Use Node 22 against a disposable local staging server with authorized market data. Inject CHART_STAGING_TOKEN using a secret manager for an already entitled test account. Set CHART_STAGING_PORT if different from 3000. Run `node scripts/chart-capacity.mjs`. The target is fixed to loopback and redirects are disabled. Never tunnel this test to production.

This smoke test rotates gold, EUR/USD and GBP/USD between H1 and weekly at 1, 2 and 4 concurrent requests, six rounds per step. It measures wall time through history and indicator delivery, excluding login, library lookup and browser painting. A truncated preview fails. The initial proposed gates are zero failed charts, first model p95 within 1 second and complete model p95 within 5 seconds. A failed step exits nonzero and prevents the next step. These are targets, not measured service levels. Test both cold and warm starts. Check browser painting separately via the chart's sbtLoadMs and confirm visible levels match a known chart.

For larger staging runs use [Grafana k6 thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/) with independent test accounts. Increase traffic gradually. Measure queue time, CPU, RAM, disk latency and feed failures alongside p95. Benchmark before and after imports and before switching hosts.

## Growth order

- Move large media and immutable archives to private object storage. Keep ownership, checksums and object locations in a database. Reconcile counts and checksums before changing readers. Retain the original until rollback is tested.
- Keep a single authority for accounts and grants. For substantial candle archives, use [time partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html) and index by broker, symbol, interval and timestamp. Import in resumable batches with a unique key. Compare counts, time gaps and OHLC values before switching reads.
- Move SBT and media jobs to separate compute when CPU-bound. Keep private script execution on trusted servers. Recheck entitlement before returning results. Preserve cancellation, bounded queues, and exact input keys. Separate interactive jobs from bulk backfills. A second process on the same Micro does not add CPU.
- Only switch traffic after a restore drill, representative load test and application health checks pass. Freeze writes for final reconciliation, maintain one writer, confirm DNS and TLS, and prepare a reverse sync before rollback if new writes have occurred.
