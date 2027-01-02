/**
 * HOURLY H1 LEVEL ENGINE (GitHub Actions, every hour): runs the owner's private SBT strategy on every
 * pair with a fundamental bias, turns the change since the previous hour into events
 * (Level activated / ready / deactivated, trade closed, market open / closed), publishes the result as
 * the release asset sbt-levels/levels.json and asks the live site to deliver phone / PC push alerts.
 * The strategy source is fetched from the live site with a GitHub OIDC token (proof that this is the
 * repository's own sbt-levels workflow on main — no shared secret) and only kept in the runner's memory
 * and temp workspace. Only levels / events (what the app already shows) are published.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { scanSymbol, currentBar, H1 } from '../server/sbt/sbtScanner';
import { BROKER_H1_SOURCE } from '../server/sbt/liveLevels';
import type { MarketSetup } from '../server/sbt/fundamentalUniverse';
import { sbtFeed } from '../src/utils/sbtMarket';
import { diffEvents, fxOpen, marketEvents, toState, type LevelEvent, type PairState } from '../server/sbt/levelEvents';

const SITE = process.env.PPFX_SITE || 'https://primepipfx.site';
const REPO = process.env.GITHUB_REPOSITORY || 'whbzafar/prime-pip-command-center-level';
const TAG = 'sbt-levels';

let strategyVersion = "";
async function loadStrategy(attempt = 1): Promise<void> {
  try { await loadStrategyOnce(); } catch (e) {
    if (attempt >= 5) throw e;
    console.warn(`strategy fetch failed (${(e as Error).message}) — the site may be waking or redeploying; retrying in 45 s`);
    await new Promise((r) => setTimeout(r, 45_000));
    return loadStrategy(attempt + 1);
  }
}
async function workflowToken() {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, tok = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !tok) throw new Error('No GitHub OIDC token available (id-token: write permission missing?)');
  const oidc = await fetch(`${url}&audience=primepipfx-sbt`, { headers: { Authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(30_000) }).then((r) => r.json());
  if(!oidc.value) throw Error('Missing workflow proof');
  return oidc.value;
}
async function loadStrategyOnce() {
  const token=await workflowToken();
  const r = await fetch(`${SITE}/api/sbt/source`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(90_000) }).then((x) => x.json());
  if (!r?.ok || !r.source) throw new Error(`Strategy not available: ${r?.error || 'unknown'}`);
  // The scanner reads its script from the local private-script store when no cloud store is configured.
  strategyVersion = r.strategyVersion || r.source.match(/strategy\s*\(\s*"([^"]+)"/)?.[1];
  if(!strategyVersion)throw Error("Missing SBT version");
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/pine_private_scripts.json', JSON.stringify([{ id: 'ppfx_sbt_levels', name: 'Prime Pip SBT (hourly job)', source: r.source, published: false, updatedAt: Date.now() }]));
}

async function main(restarted = false): Promise<void> {
  const t0 = Date.now();
  let prev: any = null;
  try {
    prev = await fetch(`https://github.com/${REPO}/releases/download/${TAG}/levels.json?minute=${Math.floor(Date.now()/60000)}`, {
      redirect: 'follow', signal: AbortSignal.timeout(15_000),
    }).then(r => (r.ok ? r.json() : null));
  } catch { /* first run or the release is unavailable */ }
  await loadStrategy();
  if (prev?.strategyVersion !== strategyVersion || prev?.brokerInputs !== BROKER_H1_SOURCE) prev = null;
  const hour = currentBar();
  if (process.env.GITHUB_EVENT_NAME !== 'push' && prev?.bar === hour && Array.isArray(prev.pairs)) {
    const openPairs = (prev.pairs as PairState[]).filter(pair => pair.market === 'crypto' || fxOpen(t0));
    if (openPairs.length && openPairs.every(pair => pair.ok && !pair.stale && pair.lastCandle === hour - H1 &&
      (!strategyVersion.endsWith(' v6.16') || (pair.context?.H4 && pair.context.Daily && pair.context.Weekly)))) {
      console.log('The current H1 scan has already published fresh levels for the open markets.');
      await deliverScan(prev);
      return;
    }
  }

  const rk = await fetch(`${SITE}/api/macro/rankings`, { signal: AbortSignal.timeout(30_000) }).then((r) => r.json());
  const universe: MarketSetup[] = rk?.data?.tradeDesk ?? [];
  if (!universe.length) throw new Error('The live terminal has not published a trade desk universe.');
  const prevMap: Record<string, PairState> = Object.fromEntries((prev?.pairs || []).map((p: PairState) => [p.symbol, p]));

  const bar = currentBar();
  const states: PairState[] = [];
  // Process open markets first during weekend refreshes.
  const queue = [...universe].sort((a,b)=>fxOpen(t0)?0:Number(b.market==='crypto')-Number(a.market==='crypto'));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let m = queue.shift(); m; m = queue.shift()) {
      // Do not hold up Binance waiting for 37 closed FOREXCOM feeds.
      const previous = prevMap[m.symbol];
      if (!fxOpen(t0) && m.market !== 'crypto' && previous) {
        states.push({...previous, score:m.score, side:m.side, stale:true});
        continue;
      }
      const t = Date.now();
      let scan: any;
      try { scan = await scanSymbol(m.symbol, bar); } catch { scan = { ok: false, code: 'run_failed' }; }
      const st = toState(m, scan.ok || scan.code !== 'run_failed' ? scan : { ...scan, error: 'The strategy could not evaluate this market.' },prevMap[m.symbol]);
      states.push(st);
      console.log(`${m.symbol.padEnd(8)} ${String(Date.now() - t).padStart(6)}ms ${st.ok ? `dir ${st.dir} L1 ${st.level1 ? 'y' : '-'} L2 ${st.level2 ? 'y' : '-'} trade ${st.inTrade ? 'y' : '-'} hit ${st.hit ? `L${st.hit.level}` : '-'}${st.stale ? ' STALE' : ''}` : `ERR ${st.error}`}`);
    }
  }));
  // A delayed job can straddle the H1 boundary. Never publish the old set as current.
  if (currentBar() !== bar) {
    if (restarted) throw new Error('Two H1 boundaries passed while scanning.');
    console.log('New H1 close during scan, refreshing the whole batch.');
    return main(true);
  }
  // Keep a pair's last good state when its scan failed this hour (no false "deactivated" from a data gap).
  if (!states.some(s => s.ok && !s.stale)) throw new Error('No market returned the latest closed H1 candle.');
  const finalStates = states.map((s) => (s.ok ? s : prevMap[s.symbol]?.ok ? { ...prevMap[s.symbol], score: s.score, side: s.side, stale: true, error: s.error } : s));
  const events: LevelEvent[] = diffEvents(prevMap, states);
  const mk = marketEvents(prev?.marketOpen, Date.now());
  events.push(...mk.events);
  const seen = new Set((prev?.events || []).map((e: LevelEvent) => e.id));
  const fresh = events.filter((e) => !seen.has(e.id)).map((e) => ({ ...e, feed: e.level ? sbtFeed(e.symbol) : e.feed }));
  for (const state of finalStates) {
    for (const level of [1, 2] as const) {
      const field = level === 1 ? 'level1' : 'level2';
      const zone = state[field];
      if (zone && [...fresh, ...(prev?.events || [])].some((e: LevelEvent) => e.kind === 'DEACTIVATED' && e.symbol === state.symbol &&
        e.level === level && e.side === state.side && e.zoneTop === zone.top && e.zoneBottom === zone.bottom)) state[field] = null;
    }
  }
  const log = [...fresh, ...(prev?.events || [])].filter((e: LevelEvent) => Date.now() - e.time < 7 * 24 * 3_600_000).slice(0, 300);
  const out = { strategyVersion, version: 3, brokerInputs: BROKER_H1_SOURCE, generatedAt: new Date().toISOString(), bar, marketOpen: mk.open, ms: Date.now() - t0, pairs: finalStates.sort((a, b) => Math.abs(b.score) - Math.abs(a.score)), fresh: fresh.map((e) => e.id), events: log };
  fs.writeFileSync('levels.json', JSON.stringify(out));
  console.log(`\n${finalStates.length} pairs · ${fresh.length} new events: ${fresh.map((e) => `${e.kind} ${e.symbol}${e.level ? ` L${e.level}` : ''}`).join(', ') || 'none'} · ${Math.round((Date.now() - t0) / 1000)}s`);
  try { execFileSync('gh', ['release', 'view', TAG, '-R', REPO], { stdio: 'ignore' }); } catch { execFileSync('gh', ['release', 'create', TAG, '-R', REPO, '--title', 'SBT H1 levels (hourly, generated)', '--notes', 'Generated every hour by .github/workflows/sbt-levels.yml. Levels and events only — no strategy code.', '--latest=false'], { stdio: 'inherit' }); }
  execFileSync('gh', ['release', 'upload', TAG, 'levels.json', '--clobber', '-R', REPO], { stdio: 'inherit' });
  await deliverScan(out);
}
async function deliverScan(out:{generatedAt:string}) {
  for (let attempt=0;attempt<6;attempt++) {
    try {
      const token=await workflowToken();
      const response=await fetch(SITE+'/api/sbt/ingest',{method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(out),signal:AbortSignal.timeout(30000)});
      const ack=await response.json();
      if (response.ok && ack.ok && Date.parse(ack.generatedAt)>=Date.parse(out.generatedAt)) {
        console.log('Confirmed H1 ingest',ack.generatedAt);
        return;
      }
    } catch { /* retry during deploy */ }
    await new Promise(r=>setTimeout(r,30000));
  }
  throw Error('Release uploaded but live ingestion not confirmed');
}
/** The candle may still be open: everything is ready, so the scan starts the moment it has closed. */
const untilClosed = () => { const ms = Math.min(21 * 60_000, Number(process.env.PPFX_SCAN_AT || 0) - Date.now()); return ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve(); };
untilClosed().then(() => main()).then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
