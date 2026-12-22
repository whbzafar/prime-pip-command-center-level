/**
 * Outbound fetch gate for the throttled free host (~0.15 CPU).
 *
 * Every HTTPS request costs a full TLS handshake there (Node's built-in fetch keeps idle connections for only a few
 * seconds). When dozens of background feeds finish at once, the event loop handles their callbacks back to back for
 * 15-20 s, which is longer than Render's 5 s health-check timeout, so the server was restarted in a loop.
 *
 * This caps how many background requests are in flight (2 during the first minutes after boot, 4 afterwards) and,
 * during boot, waits for the event loop to be responsive before starting the next one. Hosts that serve users
 * directly (AI engines, sign-in, payments, messaging, this site) are never delayed.
 */
import { calm } from './calm.js';

const BOOT_AT = Date.now();
const BOOT_WINDOW_MS = 5 * 60_000;
const MAX_WAIT_MS = 15_000;
const EXEMPT = /(googleapis|groq|cerebras|openrouter|models\.github\.ai|api\.github\.com|anthropic|openai|supabase|telegram|facebook|whatsapp|stripe|paypal|elevenlabs|deepgram|primepipfx|onrender|localhost|127\.0\.0\.1|\[::1\])/i;

// Membership and private chart storage already have short abort deadlines.
// Never leave those reads waiting behind the background market feed queue.
export function foregroundStorage(url: URL, env = process.env) {
  if (url.protocol !== 'https:') return false;
  const redis = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  try {
    if (redis && url.origin === new URL(redis).origin) return true;
    if (url.origin !== new URL(env.PPFX_SHARED_KV_URL || 'https://kvdb.io').origin) return false;
  } catch { return false; }
  const key = url.pathname.split('/').pop() || '';
  const prefix = (env.PPFX_SEALED_PREFIX || 'ppfx_sealed_users').replace(/[^a-z0-9_]/gi,'');
  return key === 'ppfx_removed_members' || key === 'ppfx_sbt_indicator_grants'
    || (!!prefix && key.startsWith(prefix + '_')) || key.startsWith('ppfx_sealed_sbt_trials_');
}

let active = 0;
const waiters: Array<() => void> = [];
export const fetchStats = new Map<string, number>();

const limit = () => (Date.now() - BOOT_AT < BOOT_WINDOW_MS ? 2 : 4);

function acquire(signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  if (active < limit()) { active++; return Promise.resolve(); }
  return new Promise<void>((resolve,reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
    };
    const remove = () => {
      const i=waiters.indexOf(go);
      if (i>=0) waiters.splice(i,1);
      cleanup();
    };
    const abort = () => { remove(); reject(signal?.reason); };
    const go = () => { cleanup(); active++; resolve(); };
    // Never launch a burst of expired requests when the server is overloaded.
    const timer = setTimeout(() => {
      remove();
      if (signal?.aborted) reject(signal.reason);
      else { active++; resolve(); }
    }, MAX_WAIT_MS);
    signal?.addEventListener('abort',abort,{once:true});
    waiters.push(go);
  });
}
function release(): void {
  active = Math.max(0, active - 1);
  while (waiters.length && active < limit()) { const next = waiters.shift()!; next(); }
}

export function installFetchGate(): void {
  const g = globalThis as any;
  if (g.__ppfxFetchGate || typeof g.fetch !== 'function') return;
  g.__ppfxFetchGate = true;
  const orig: typeof fetch = g.fetch.bind(globalThis);
  g.fetch = (async (input: any, init?: any) => {
    let host = '';
    try { const target = new URL(typeof input === 'string' ? input : input?.href ?? input?.url);
      host = target.hostname;
      if (foregroundStorage(target)) return orig(input, init); } catch { /* relative or invalid: let fetch report it */ }
    if (Date.now() - BOOT_AT < 60_000) fetchStats.set(host || '?', (fetchStats.get(host || '?') || 0) + 1);
    if (!host || EXEMPT.test(host)) return orig(input, init);
    const signal = init && 'signal' in init ? init.signal : input?.signal;
    await acquire(signal);
    try {
      if (Date.now() - BOOT_AT < BOOT_WINDOW_MS) await calm(1_500, 150);
      signal?.throwIfAborted();
      return await orig(input, init);
    } finally { release(); }
  }) as typeof fetch;
}

installFetchGate();
