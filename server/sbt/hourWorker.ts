import { currentBar, scanInHourWorker } from './sbtScanner.js';

process.once('message', async ({ symbol, bar }: { symbol: string; bar: number }) => {
  try {
    if (typeof symbol !== 'string' || bar !== currentBar()) { process.exit(1); }
    const result = await scanInHourWorker(symbol, bar);
    process.send?.(result, () => process.exit(0));
  } catch {
    process.exit(1);
  }
});
