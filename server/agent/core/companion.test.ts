import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { CompanionHub, validateArgs, planWithoutModel } from './companion';
import { MemKv } from './persist';
// @ts-ignore — plain ESM script shipped to users' computers
import { inside, perform } from '../../../public/companion/prime-companion.mjs';

describe('companion hub (server side)', () => {
  it('pairs once with a code, stores only a token hash, and authenticates', async () => {
    const kv = new MemKv(); const h = new CompanionHub(kv); const { code } = h.createPairCode('owner');
    const r = await h.claim(code, { name: 'Laptop', platform: 'win32/x64', roots: ['C:\\Prime'] }); expect(r.token.length).toBeGreaterThan(30);
    await expect(h.claim(code, {})).rejects.toThrow(/wrong or expired/); expect(JSON.stringify((await kv.list('companion/')))).not.toContain(r.token);
    expect((await h.auth(r.token)).id).toBe(r.deviceId); await expect(h.auth('x'.repeat(40))).rejects.toThrow(/not paired/);
  });
  it('a pairing code expires after 10 minutes', async () => { let t = 0; const h = new CompanionHub(new MemKv(), () => t); const { code } = h.createPairCode('u'); t = 11 * 60_000; await expect(h.claim(code, {})).rejects.toThrow(/expired/); });
  it('only the owner can queue commands, arguments are validated, and the device receives them by long poll', async () => {
    const h = new CompanionHub(new MemKv()); const { code } = h.createPairCode('owner'); const { deviceId, token } = await h.claim(code, { roots: ['/x'] }); const d = await h.auth(token);
    await expect(h.enqueue('student', deviceId, 'list', { path: '/x' })).rejects.toThrow(/not paired to your account/);
    await expect(h.enqueue('owner', deviceId, 'format_disk', {})).rejects.toThrow(/Unknown action/); await expect(h.enqueue('owner', deviceId, 'open_url', { url: 'file:///etc/passwd' })).rejects.toThrow(/http/);
    const waiting = h.next(d, 5000); const c = await h.enqueue('owner', deviceId, 'list', { path: '/x' }); const got = await waiting; expect(got.map((x) => x.id)).toEqual([c.id]);
    h.report(d, c.id, { ok: true, result: { entries: [] } }); expect(h.get('owner', c.id).state).toBe('done'); expect(() => h.get('student', c.id)).toThrow(/Not found/);
    expect(() => h.report(d, c.id, { ok: true })).toThrow(/not waiting/);
  });
  it('declined and failed results are recorded as such', async () => {
    const h = new CompanionHub(new MemKv()); const { code } = h.createPairCode('o'); const { deviceId, token } = await h.claim(code, {}); const d = await h.auth(token);
    const a = await h.enqueue('o', deviceId, 'delete', { path: '/x/a' }); const b = await h.enqueue('o', deviceId, 'read', { path: '/x/b' }); await h.next(d, 0);
    h.report(d, a.id, { declined: true }); h.report(d, b.id, { ok: false, error: 'outside the folders' }); expect(h.get('o', a.id)).toMatchObject({ state: 'declined', error: /declined/ }); expect(h.get('o', b.id)).toMatchObject({ state: 'failed', error: 'outside the folders' });
  });
  it('disconnecting revokes the token and cancels waiting commands', async () => {
    const h = new CompanionHub(new MemKv()); const { code } = h.createPairCode('o'); const { deviceId, token } = await h.claim(code, {}); const c = await h.enqueue('o', deviceId, 'list', { path: '/' });
    await h.revoke('o', deviceId); await expect(h.auth(token)).rejects.toThrow(/disconnected/); expect(h.get('o', c.id).state).toBe('expired'); expect(await h.view('o')).toEqual([]);
  });
  it('validates every action\'s arguments', () => { expect(validateArgs('search', { path: '/a' })).toMatch(/query/); expect(validateArgs('browse', { url: 'https://x.com', steps: new Array(31).fill({}) })).toMatch(/30/); expect(validateArgs('run', { command: 'ls' })).toBeNull(); });
  it('rule planner turns plain instructions into safe steps', () => {
    expect(planWithoutModel('open https://primepipfx.site please', '/r')[0]).toMatchObject({ action: 'open_url', args: { url: 'https://primepipfx.site' } });
    expect(planWithoutModel('delete "C:\\Users\\W\\Prime\\old.txt"', '/r')[0]).toMatchObject({ action: 'delete', args: { path: 'C:\\Users\\W\\Prime\\old.txt' } });
    expect(planWithoutModel('find invoices in my folder', '/r')[0]).toMatchObject({ action: 'search', args: { path: '/r', query: 'invoices' } });
    expect(planWithoutModel('read ~/Prime/notes.md', '/r')[0]).toMatchObject({ action: 'read', args: { path: '~/Prime/notes.md' } });
  });
});

describe('companion program (runs on the user computer)', () => {
  const mk = () => { const root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'pc-root-')); const out = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'pc-out-')); fs.writeFileSync(path.join(root, 'a.txt'), 'hello'); fs.writeFileSync(path.join(out, 'secret.txt'), 'nope'); return { root, out, cfg: { roots: [root], allowShell: false } }; };
  it('refuses paths outside the allowed folders, including .. and symlinks', () => {
    const { root, out } = mk(); expect(inside([root], path.join(root, 'a.txt'))).toBe(fs.realpathSync(path.join(root, 'a.txt')));
    expect(() => inside([root], path.join(root, '..', path.basename(out), 'secret.txt'))).toThrow(/outside/); expect(() => inside([root], '/etc/passwd')).toThrow(/outside/);
    fs.symlinkSync(out, path.join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir'); expect(() => inside([root], path.join(root, 'link', 'secret.txt'))).toThrow(/outside/);
    expect(inside([root], path.join(root, 'new', 'file.txt'))).toContain('file.txt');
  });
  it('reads and lists without asking, but asks before any change', async () => {
    const { root, cfg } = mk(); let asked = 0; const yes = async () => { asked++; return true; }; const no = async () => { asked++; return false; };
    expect((await perform({ action: 'read', args: { path: path.join(root, 'a.txt') } }, cfg, yes)).content).toBe('hello'); expect((await perform({ action: 'list', args: { path: root } }, cfg, yes)).entries.length).toBe(1); expect(asked).toBe(0);
    expect(await perform({ action: 'write', args: { path: path.join(root, 'b.txt'), content: 'x' } }, cfg, no)).toEqual({ declined: true }); expect(fs.existsSync(path.join(root, 'b.txt'))).toBe(false); expect(asked).toBe(1);
    await perform({ action: 'write', args: { path: path.join(root, 'sub', 'b.txt'), content: 'x' } }, cfg, yes); expect(fs.readFileSync(path.join(root, 'sub', 'b.txt'), 'utf8')).toBe('x');
  });
  it('delete moves to a recoverable trash; the allowed folder itself can never be deleted', async () => {
    const { root, cfg } = mk(); const r = await perform({ action: 'delete', args: { path: path.join(root, 'a.txt') } }, cfg, async () => true);
    expect(fs.existsSync(path.join(root, 'a.txt'))).toBe(false); expect(fs.readFileSync(r.movedTo, 'utf8')).toBe('hello'); expect(r.movedTo).toContain('.prime-trash');
    await expect(perform({ action: 'delete', args: { path: root, permanent: true } }, cfg, async () => true)).rejects.toThrow(/cannot be deleted/);
  });
  it('move never overwrites, search finds files, terminal commands are off unless allowed', async () => {
    const { root, cfg } = mk(); fs.writeFileSync(path.join(root, 'c.txt'), 'c');
    await expect(perform({ action: 'move', args: { from: path.join(root, 'a.txt'), to: path.join(root, 'c.txt') } }, cfg, async () => true)).rejects.toThrow(/already exists/);
    expect((await perform({ action: 'search', args: { path: root, query: 'C.T' } }, cfg, async () => true)).matches.length).toBe(1);
    await expect(perform({ action: 'run', args: { command: 'echo hi' } }, cfg, async () => true)).rejects.toThrow(/switched off/);
    const r = await perform({ action: 'run', args: { command: 'echo prime-ok' } }, { ...cfg, allowShell: true }, async () => true); expect(r.stdout).toContain('prime-ok'); expect(r.exitCode).toBe(0);
  });
});
