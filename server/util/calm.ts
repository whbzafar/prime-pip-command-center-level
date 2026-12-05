/**
 * The free Render host has ~0.15 CPU, so background jobs that run back to back starve the HTTP server
 * (health checks time out after 5 s and Render restarts the process, which then repeats the same startup
 * work: a restart loop). `calm()` lets a background job wait until the event loop is responsive again
 * before it starts its next unit of work, so user requests and the health check always get through.
 */
export async function calm(maxWaitMs = 6_000, lagLimitMs = 120): Promise<void> {
  const until = Date.now() + maxWaitMs;
  for (;;) {
    const t = Date.now();
    await new Promise<void>((r) => setTimeout(r, 25));
    const lag = Date.now() - t - 25;
    if (lag <= lagLimitMs || Date.now() >= until) { await new Promise<void>((r) => setImmediate(r)); return; }
    await new Promise<void>((r) => setTimeout(r, 300));
  }
}

let lagTimer: NodeJS.Timeout | null = null;
/** Logs when the event loop was blocked for more than ~2 s, so stalls that fail Render's 5 s health check show up in the logs. */
export function startLagWatch(): void {
  if (lagTimer) return;
  let last = Date.now();
  lagTimer = setInterval(() => {
    const now = Date.now();
    const lag = now - last - 1000;
    last = now;
    if (lag > 2_000) console.warn(`[Lag] event loop was blocked for about ${(lag / 1000).toFixed(1)} s`);
  }, 1000);
  lagTimer.unref?.();
}
