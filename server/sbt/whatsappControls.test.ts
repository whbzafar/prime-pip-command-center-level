import { it, expect, vi } from 'vitest';
import { writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { once } from 'node:events';
import { registerWhatsAppRoutes } from '../whatsapp';
const sandbox = vi.hoisted(() => ({ dir: '' }));
vi.mock('../dataPath.js', () => ({ getDataDir: () => sandbox.dir }));
vi.mock('../durableStore.js', () => ({ durableEnabled: false, redisCmd: async () => null }));
vi.mock('../authService.js', () => ({
  readUsers: () => [
    { name: 'One', whatsapp: '+910000000111' },
    { name: 'Two', whatsapp: '+910000001111' },
  ],
  isActiveCommunityMember: () => true,
  syncUsersFromDurable: async () => {},
}));
vi.mock('../commandCenterService.js', () => ({ getSessionConfig: () => ({ ownerWhatsApp: '' }) }));
it('checks admin access and persists only the selected switches across status reads', async () => {
  sandbox.dir = mkdtempSync(join(tmpdir(), 'wa-test-'));
  const app = express();
  app.use(express.json());
  registerWhatsAppRoutes(
    app,
    (req, res, next) => {
      if (req.headers.authorization === 'test') next();
      else res.sendStatus(403);
    },
    async () => null,
  );
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + (server.address() as any).port + '/api/admin/whatsapp/';
    const headers = { authorization: 'test', 'content-type': 'application/json' };
    const read = async () => (await (await fetch(url + 'status', { headers })).json()) as any;
    const write = (target: string, revision: string, enabled: boolean) =>
      fetch(url + 'delivery', {
        method: 'POST',
        headers,
        body: JSON.stringify({ target, revision, enabled }),
      });
    expect((await fetch(url + 'delivery', { method: 'POST' })).status).toBe(403);
    const receiptFile = join(sandbox.dir, 'wa-receipts.json');
    writeFileSync(receiptFile, JSON.stringify([{at:10,delivery:'submitted',messageId:'a'},{at:12,delivery:'delivered',messageId:'a'}]));
    try {
      expect((await read()).log.map((x:any)=>x.delivery)).toEqual(['delivered','submitted']);
    } finally { unlinkSync(receiptFile); }
    const initial = await read();
    const [first, second] = initial.recipients;
    expect(first.number).toEqual(second.number);
    expect(first.id).not.toBe(second.id);
    expect((await write(first.id, initial.revision, false)).status).toBe(200);
    const single = await read();
    expect(single.recipients.slice(0, 2).map((r: any) => r.enabled)).toEqual([false, true]);
    expect((await write('students', initial.revision, true)).status).toBe(409);
    expect((await write('students', single.revision, false)).status).toBe(200);
    const off = await read();
    expect(off.recipients.every((r: any) => r.enabled === (r.kind === 'owner'))).toBe(true);
    expect((await write('students', off.revision, true)).status).toBe(200);
    expect((await read()).recipients.every((r: any) => r.enabled)).toBe(true);
  } finally {
    server.close();
    try {
      unlinkSync(join(sandbox.dir, 'wa-delivery.json'));
    } catch {}
    rmdirSync(sandbox.dir);
  }
});
