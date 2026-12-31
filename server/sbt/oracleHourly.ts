import { fork } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { freemem, setPriority, totalmem } from 'node:os';
import path from 'node:path';
import { containerMemory, isMediaActive } from '../runtimeMemory.js';
import type { SbtFail, SbtScan } from './sbtScanner.js';

const worker = () => path.join(process.cwd(), 'dist', 'sbt-hour-worker.cjs');
function freeMiB() {
  const limited = containerMemory()?.free ?? Infinity;
  try {
    const available = Number(readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m)?.[1]);
    if (Number.isFinite(available)) return Math.min(limited, available / 1024);
  } catch { /* Use Node's memory estimate if procfs is unavailable. */ }
  return Math.min(limited, (process.availableMemory?.() ?? freemem()) / 2 ** 20);
}

/**
 * One scan takes 5 to 8 seconds of a fast processor. The free 1 GB machine only has a steady eighth of a slow one: scanning there kept it
 * busy all day, most scans ran out of time, and every page waited for seconds. Such a machine leaves it to the hourly job on GitHub.
 * PPFX_ORACLE_H1=1 switches it on regardless.
 */
export const tooSmallToScan = (totalMiB = totalmem() / 2 ** 20, force = process.env.PPFX_ORACLE_H1) => force !== '1' && totalMiB < 1800;
type DeferredScan = 'disabled' | 'worker-unavailable' | 'waiting-for-media' | 'waiting-for-memory';
type FinishedScan = { result: SbtScan | SbtFail } | { stopped: 'worker-unavailable' | 'paused-for-memory' | 'paused-for-media' | 'timed-out' | 'worker-failed' };

/** A short, low-priority process for one missing candle. Never queues work in the chart engine. */
export function scanOnOracle(symbol: string, bar: number, version:string): Promise<FinishedScan> | DeferredScan {
  if (process.platform !== 'linux' || process.env.RENDER === 'true' || process.env.PPFX_ORACLE_H1 === '0' || tooSmallToScan()) return 'disabled';
  if (!existsSync(worker())) return 'worker-unavailable';
  if (isMediaActive()) return 'waiting-for-media';
  const available = freeMiB();
  if (available < 250) return 'waiting-for-memory';

  return new Promise(resolve => {
    // Allow the private script and higher-timeframe runs to share a larger
    // heap only when the container and host both have headroom.
    const heap = Math.min(256, Math.max(132, Math.floor(available - 175)));
    const child = fork(worker(), { execArgv: ['--max-old-space-size='+heap], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    let outcome: FinishedScan = { stopped: 'worker-failed' };
    const stop = (stopped: Extract<FinishedScan, { stopped: string }>['stopped']) => {
      outcome = { stopped };
      child.kill('SIGKILL');
    };
    const watchdog = setTimeout(() => stop('timed-out'), 150_000);
    const memoryWatch = setInterval(() => {
      if (freeMiB() < 110) stop('paused-for-memory');
      else if (isMediaActive()) stop('paused-for-media');
    }, 1000);
    const finish = () => {
      clearTimeout(watchdog);
      clearInterval(memoryWatch);
      resolve(outcome);
    };
    child.on('error', finish);
    child.once('close', (code,signal) => {
      if ('stopped' in outcome && outcome.stopped==='worker-failed')
        console.warn('[SBT] Hourly worker exited without a result', {symbol,code,signal,heap});
      finish();
    });
    child.once('message', (result: SbtScan | SbtFail) => { outcome = { result }; });
    if (child.pid === undefined) return;
    try {
      setPriority(child.pid, 15);
    } catch {
      stop('worker-unavailable');
      return;
    }
    child.send({ symbol, bar, version }, error => { if (error) stop('worker-failed'); });
  });
}
