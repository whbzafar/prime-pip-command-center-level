import type { Router } from 'express';
export const currencies = ['PKR', 'INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'];
export function purchaseParams(currency: unknown, amount: unknown) {
  if (
    typeof currency !== 'string' ||
    !currencies.includes(currency) ||
    typeof amount !== 'string' ||
    !/^\d{1,9}(\.\d{1,2})?$/.test(amount) ||
    Number(amount) <= 0
  )
    throw Error('Invalid amount or currency');
  return {
    productsAvailed: 'BUY',
    fiatCurrency: currency,
    fiatAmount: Number(amount),
    cryptoCurrencyCode: 'USDT',
  };
}
export function walletOnramp(router: Router) {
  const { TRANSAK_KEY: apiKey, TRANSAK_SECRET: secret, TRANSAK_MODE: mode } = process.env;
  const enabled = !!(apiKey && secret && (mode === 'sandbox' || mode === 'production'));
  const suffix = mode === 'production' ? '' : '-stg';
  const last = new Map<string, number>();
  router.get('/checkout', (_, res) => {
    res.json({ currencies, mode: enabled ? mode : 'offline' });
  });
  router.post('/checkout', async (req, res) => {
    if (!enabled || !secret || !apiKey) return res.sendStatus(503);
    if (!req.is('application/json')) return res.sendStatus(415);
    let params;
    try {
      params = purchaseParams(req.body?.currency, req.body?.amount);
    } catch {
      return res.sendStatus(400);
    }
    const id = res.locals.actor.id,
      now = Date.now();
    if (now - (last.get(id) || 0) < 15000) return res.sendStatus(429);
    last.set(id, now);
    setTimeout(() => last.delete(id), 15000);
    try {
      const post = async (url: string, headers: Record<string, string>, body: object) => {
        const r = await fetch(url, {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify(body),
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        });
        if (!r.ok) throw Error();
        return ((await r.json()) as any).data;
      };
      const { accessToken } = await post(
        'https://api' + suffix + '.transak.com/partners/api/v2/refresh-token',
        { 'api-secret': secret },
        { apiKey },
      );
      if (!accessToken) throw Error();
      const { widgetUrl } = await post(
        'https://api-gateway' + suffix + '.transak.com/api/v2/auth/session',
        { 'access-token': accessToken },
        { widgetParams: { apiKey, referrerDomain: 'primepipfx.site', ...params } },
      );
      const url = new URL(widgetUrl);
      if (url.origin !== 'https://global' + suffix + '.transak.com' || !url.searchParams.get('sessionId'))
        throw Error();
      return res.json({ url: url.href });
    } catch {
      return res.sendStatus(502);
    }
  });
}
