import { currentBar, sbtStatus, scanInHourWorker } from './sbtScanner.js';

process.once('message', async ({ symbol, bar, version }: { version:string; symbol: string; bar: number }) => {
  try {
    if (typeof symbol !== 'string' || bar !== currentBar()) { process.exit(1); }
    if ((await sbtStatus()).version !== version) {
      process.send?.({ok:false,symbol,code:'not_configured',error:'Waiting for matching strategy'},()=>process.exit(0));
      return;
    }
    const result = await scanInHourWorker(symbol, bar);
    process.send?.(result, () => process.exit(0));
  } catch {
    process.exit(1);
  }
});
