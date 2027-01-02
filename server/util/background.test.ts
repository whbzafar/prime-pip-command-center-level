import { spawn } from 'node:child_process';
import os from 'node:os';
import { expect, it } from 'vitest';
import { calmHelpers, HELPER_PRIORITY } from './background';

it('starts helper processes behind the web server and leaves the server itself alone', async () => {
  calmHelpers(); calmHelpers();
  const own = os.getPriority(); const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 2000)']);
  expect(os.getPriority(child.pid!)).toBe(Math.max(own, HELPER_PRIORITY)); expect(os.getPriority()).toBe(own);
  child.kill();
  const missing = spawn('/no/such/program'); const failed = new Promise(r => missing.once('error', r)); expect(await failed).toBeTruthy();
});
