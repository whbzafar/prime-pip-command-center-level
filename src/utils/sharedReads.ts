// Share only pending GETs. Dispatch all copies before any caller can consume
// the body. Single readers (the common case) never tee the response stream.
export function sharedReads(send: typeof fetch): typeof fetch {
  type Reader = { resolve: (value: Response) => void; reject: (error: unknown) => void };
  const pending = new Map<string, Reader[]>();
  const options = new Set(['method', 'headers', 'cache', 'credentials', 'mode', 'redirect', 'referrer', 'referrerPolicy', 'integrity']);
  return (input, init) => {
    if (typeof input !== 'string' || !input.startsWith('/api/') ||
        (init?.method ?? 'GET').toUpperCase() !== 'GET' || init?.signal || init?.body ||
        (init && Object.keys(init).some(k => !options.has(k)))) return send(input, init);
    let key: string;
    try {
      const headers: string[][] = [];
      new Headers(init?.headers).forEach((value, name) => headers.push([name, value]));
      key = JSON.stringify([input, headers, init?.cache, init?.credentials, init?.mode,
        init?.redirect, init?.referrer, init?.referrerPolicy, init?.integrity]);
    } catch { return send(input, init); }

    const waiting = pending.get(key);
    if (waiting) return new Promise<Response>((resolve,reject) => waiting.push({resolve,reject}));
    const readers: Reader[] = [];
    const result = send(input, init);
    pending.set(key, readers);
    return result.then(response => {
      pending.delete(key);
      for (const reader of readers) {
        try { reader.resolve(response.clone()); } catch (err) { reader.reject(err); }
      }
      return response;
    }, error => {
      pending.delete(key);
      for (const reader of readers) reader.reject(error);
      throw error;
    });
  };
}
