import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import { freemem, setPriority } from 'node:os';
import path from 'node:path';
import { containerMemory, isMediaActive } from '../runtimeMemory.js';
import type { SbtFail, SbtScan } from './sbtScanner.js';

const worker = () => path.join(process.cwd(), 'dist', 'sbt-hour-worker.cjs');
const freeMiB = () => containerMemory()?.free ?? (process.availableMemory?.() || freemem()) / 2 ** 20;

/** A short, low-priority process for one missing candle. Never queues work in the chart engine. */
export function scanOnOracle(symbol: string, bar: number): Promise<SbtScan | SbtFail | null> | undefined {
  if (process.platform !== 'linux' || process.env.RENDER || process.env.PPFX_ORACLE_H1 === '0' ||
      !existsSync(worker()) || isMediaActive() || freeMiB() < 330) return;

  return new Promise(resolve => {
    const child = fork(worker(), { execArgv: ['--max-old-space-size=160'], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    let result: SbtScan | SbtFail | null = null;
    const stop = () => { child.kill('SIGKILL'); };
    const watchdog = setTimeout(stop, 40_000);
    const memoryWatch = setInterval(() => { if (freeMiB() < 140 || isMediaActive()) stop(); }, 1000);
    const finish = () => {
      clearTimeout(watchdog);
      clearInterval(memoryWatch);
      resolve(result);
    };
    child.on('error', finish);
    child.once('close', finish);
    child.once('message', (value: SbtScan | SbtFail) => { result = value; });
    try {
      if (child.pid === undefined) return;
      setPriority(child.pid, 15);
      child.send({ symbol, bar }, error => { if (error) stop(); });
    } catch {
      stop();
    }
  });
}
