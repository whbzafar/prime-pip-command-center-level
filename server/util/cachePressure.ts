import { readFileSync } from 'node:fs';
import { totalmem } from 'node:os';
import { getHeapStatistics } from 'node:v8';

const MiB = 1024 * 1024;
function availableMiB() {
  if (process.platform === 'linux') {
    try {
      // Includes reclaimable filesystem cache, unlike os.freemem().
      const match = /^MemAvailable:\s+(\d+) kB/m.exec(readFileSync('/proc/meminfo','utf8'));
      if (match) return Number(match[1]) / 1024;
    } catch { /* keep conservative thresholds without host telemetry */ }
  }
  return undefined;
}

// Use both limits: a container can be healthy while its VM is under pressure.
export function shouldTrimCaches(
  usage: {rss:number; heapUsed:number},
  container: {limit:number; free:number} | null,
  host = totalmem()/MiB,
  available: number | undefined = availableMiB(),
  heapLimit = getHeapStatistics().heap_size_limit/MiB,
) {
  const limit = Math.min(host, container?.limit ?? Infinity);
  const headroom = Math.min(available ?? Infinity, container?.free ?? Infinity);
  const legacy = limit <= 768 || !Number.isFinite(headroom);
  const reserve = legacy ? 130 : Math.min(320, limit * 0.18);
  const rssCap = legacy ? 440 : Math.min(2048, limit * 0.62);
  const heapCap = legacy ? 220 : Math.min(1024, limit * 0.36, heapLimit * 0.8);
  return headroom < reserve || usage.rss / MiB > rssCap || usage.heapUsed / MiB > heapCap;
}

// On a Micro VM, give the history caches a chance to release memory before
// discarding compiled indicators. Never defer under critical pressure.
export function deferPineTrim(
  previousDeferrals: number, usage: {rss:number;heapUsed:number},
  container: {limit:number;free:number}|null, host=totalmem()/MiB,
  available=availableMiB(), heapLimit=getHeapStatistics().heap_size_limit/MiB,
) {
  const limit=Math.min(host,container?.limit ?? Infinity);
  return limit>768 && limit<=1536 && previousDeferrals<2 &&
    available!==undefined && Number.isFinite(available) &&
    Math.min(available,container?.free ?? Infinity)>=128 &&
    usage.rss/MiB<limit*0.70 && usage.heapUsed/MiB<Math.min(limit*0.4,heapLimit*0.85);
}
