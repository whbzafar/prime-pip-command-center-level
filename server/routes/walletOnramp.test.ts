import { expect, it } from 'vitest';
import { purchaseParams } from './walletOnramp';
it('locks the asset and order side', () => {
  for (const currency of ['PKR', 'INR'])
    expect(purchaseParams(currency, '125.25')).toEqual({
      fiatCurrency: currency,
      fiatAmount: 125.25,
      productsAvailed: 'BUY',
      cryptoCurrencyCode: 'USDT',
    });
});
it('rejects invalid amounts and unsupported currencies', () => {
  for (const amount of ['1e8', '0', '-1', '1.0001', Infinity, null])
    expect(() => purchaseParams('INR', amount)).toThrow();
  expect(() => purchaseParams('ABC', '250')).toThrow();
});
