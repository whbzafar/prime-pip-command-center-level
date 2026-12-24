import type { PineWorkerEngine } from '@luxalgo/vela-pinets';

/**
 * The browser-side Pine engine is about half of the chart download, and the private SBT indicator never uses it (it runs on the
 * server). It is therefore fetched only when an indicator that really runs in the browser is added.
 */
export class LazyPineEngine {
  readonly language = 'pine' as const;
  readonly capabilities = { streaming: true, visibleRange: true, inputs: true, props: true };
  private engine?: PineWorkerEngine;
  private loading?: Promise<PineWorkerEngine>;
  private closed = false;

  private load() {
    return this.loading ??= import('@luxalgo/vela-pinets').then(({ PineWorkerEngine }) => {
      if (this.closed) throw new Error('The chart was closed.');
      return this.engine = new PineWorkerEngine();
    }).catch(error => {
      this.loading = undefined; // a dropped connection can be retried
      throw error;
    });
  }

  prepare: PineWorkerEngine['prepare'] = async (source, instanceId) => (await this.load()).prepare(source, instanceId);

  // The chart only executes a script after prepare() has resolved, so the engine is present here.
  execute: PineWorkerEngine['execute'] = (request, handlers) => {
    if (!this.engine) throw new Error('The indicator engine is not ready.');
    return this.engine.execute(request, handlers);
  };

  terminate() { this.closed = true; this.engine?.terminate(); }
}
