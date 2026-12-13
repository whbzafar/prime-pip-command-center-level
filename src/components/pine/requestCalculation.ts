// Only for read-only calculation requests. Keep the original timeout and cancellation.
export async function requestCalculation(init: RequestInit, url = '/api/pine/run'): Promise<Response> {
  const delays = [900, 3000, 8000];
  for (let attempt = 0; ; attempt++) {
    init.signal?.throwIfAborted();
    const response = await fetch(url, init);
    if (![502, 503, 504].includes(response.status) || attempt >= delays.length) return response;
    await response.body?.cancel().catch(() => {});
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
