/**
 * Everything the server starts beside itself (test browser, video tools, the hourly level calculation) is work that may take a few
 * seconds longer. Pages, prices and sign-ins may not. On the free server all of them share one small processor core, so each helper
 * process starts with a lower priority: it uses the time that is left over and gives way as soon as somebody opens something.
 */
import { ChildProcess } from 'node:child_process';
import os from 'node:os';

export const HELPER_PRIORITY = 10;
const proto = ChildProcess.prototype as unknown as { spawn: (...args: unknown[]) => number; __ppfxCalm?: boolean };
export function calmHelpers() {
  if (proto.__ppfxCalm) return;
  const start = proto.spawn;
  proto.__ppfxCalm = true;
  proto.spawn = function (this: ChildProcess, ...args: unknown[]) {
    const result = start.apply(this, args);
    try { if (this.pid) os.setPriority(this.pid, HELPER_PRIORITY); } catch { /* already finished, or not allowed here */ }
    return result;
  };
}
