// Only for read-only calculation requests. Keep the original timeout and cancellation.
export async function requestCalculation(init: RequestInit, url = '/api/pine/run'): Promise<Response> {
  // Express inflates gzip before parsing JSON. Compress the candle payload
  // once and reuse the immutable Blob across transient gateway retries.
  if (url === '/api/pine/run' && typeof init.body === 'string' &&
      init.body.length >= 16384 && typeof CompressionStream !== 'undefined') {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Encoding')) {
      try {
        const body = await new Response(new Blob([init.body]).stream()
          .pipeThrough(new CompressionStream('gzip'))).blob();
        if (body.size < init.body.length) {
          headers.set('Content-Encoding', 'gzip');
          init = { ...init, body, headers };
        }
      } catch { /* Keep plain JSON for browsers without streaming gzip. */ }
    }
  }
  const delays = [350, 1400, 4200];
  for (let attempt = 0; ; attempt++) {
    init.signal?.throwIfAborted();
    try {
      const response = await fetch(url, init);
      if (![502, 503, 504].includes(response.status) || attempt >= delays.length) return response;
      await response.body?.cancel().catch(() => {});
    } catch (error) {
      if (!(error instanceof TypeError) || attempt >= delays.length || init.signal?.aborted) throw error;
    }
    const signal = init.signal;
    signal?.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', abort);
        resolve();
      }, delays[attempt] + Math.random() * 450);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
}
