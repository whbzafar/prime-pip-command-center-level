import { readFileSync } from 'node:fs';
import { totalmem } from 'node:os';

const MIB = 1024 * 1024;
const files = [
  ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory.current'],
  ['/sys/fs/cgroup/memory/memory.limit_in_bytes', '/sys/fs/cgroup/memory/memory.usage_in_bytes'],
];

export function containerMemory() {
  for (const [limitFile, usageFile] of files) {
    try {
      const limit = Number(readFileSync(limitFile, 'utf8'));
      const used = Number(readFileSync(usageFile, 'utf8'));
      if (limit > 0 && limit < 2 ** 50 && Number.isFinite(used)) {
        return { limit: limit / MIB, free: Math.max(0, limit - used) / MIB };
      }
    } catch { /* A host can expose cgroup v1 or v2, or neither. */ }
  }
  const limit = process.constrainedMemory?.();
  if (limit > 0) {
    const free = process.availableMemory?.() ?? (limit - process.memoryUsage.rss());
    return { limit: Math.min(limit, totalmem()) / MIB, free: Math.max(0, free) / MIB }; // without a limit the system reports an absurd number instead of the real memory
  }
  return null;
}

export const smallContainer = () => (containerMemory()?.limit ?? Infinity) <= 768;
let mediaActive = false;
export const isMediaActive = () => mediaActive;
export function setMediaActive(active: boolean) { mediaActive = active; }
