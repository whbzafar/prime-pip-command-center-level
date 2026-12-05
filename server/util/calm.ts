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
