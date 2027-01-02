#!/usr/bin/env node
// Is there an H1 scan to do? Runs before anything is installed, so a start that is not needed costs a few seconds.
// GitHub starts scheduled jobs of this repository only a few times a day, so the scan listens to every other job as well
// and, where the waiting timer is set up, starts itself again for the next hour.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const H1 = 3_600_000, AHEAD = 20 * 60_000, SETTLE = 20_000;
/** `run`: scan now or at `at`; `at` is the moment the next candle has closed when the present one is already published. */
export function due(now, published, force = false) {
  const bar = Math.floor(now / H1) * H1;
  const fresh = published?.bar === bar && Array.isArray(published.pairs) && published.pairs.some((p) => p?.ok && !p.stale && p.lastCandle === bar - H1);
  const incomplete = fresh && published.strategyVersion?.endsWith(' v6.16') &&
    published.pairs.some(p => p?.ok && !p.stale && p.lastCandle === bar - H1 &&
      ['H4','Daily','Weekly'].some(tf => p.context?.[tf]?.dir == null));
  if (force || !fresh || incomplete) return { run: true, at: 0 };
  const next = bar + H1 + SETTLE;
  return next - now <= AHEAD ? { run: true, at: next } : { run: false, at: 0 };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repo = process.env.GITHUB_REPOSITORY || 'whbzafar/prime-pip-command-center-level'; let published = null;
  try { const r = await fetch(`https://github.com/${repo}/releases/download/sbt-levels/levels.json?minute=${Math.floor(Date.now() / 60_000)}`, { redirect: 'follow', signal: AbortSignal.timeout(20_000) }); if (r.ok) published = await r.json(); } catch { /* scan when in doubt */ }
  const d = due(Date.now(), published, process.env.GITHUB_EVENT_NAME === 'push');
  console.log(d.run ? (d.at ? `Next candle closes at ${new Date(d.at).toISOString()}: getting ready.` : 'This hour is not published yet.') : 'This hour is published and the next candle is far away.');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `run=${d.run}\nat=${d.at}\n`);
}
