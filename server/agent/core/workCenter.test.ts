import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { MemKv } from './persist';
import { JobCenter } from './jobCenter';
import { ArtifactStore, safeName, LIMITS } from './artifacts';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'art-'));
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);

describe('JobCenter', () => {
  it('records real events, reports progress only from declared steps, and persists across instances', async () => {
    const kv = new MemKv(); const jc = new JobCenter(kv);
    const { jobId } = await jc.run('u1', 'demo', 'Demo job', async (c) => { c.step(1, 'first', 'done'); c.step(2, 'second', 'skipped', 'not needed'); c.warn('careful'); return 7; }, 4);
    const j = await jc.get('u1', jobId); expect(j.status).toBe('succeeded'); expect(j.progress).toEqual({ done: 2, total: 4 }); expect(j.events.map((e) => e.type)).toEqual(['started', 'step', 'step', 'warning', 'finished']);
    await jc.flush(); const again = new JobCenter(kv); expect((await again.get('u1', jobId)).events.length).toBe(5);
  });
  it('shows no progress when no step total was declared (nothing is invented)', async () => {
    const jc = new JobCenter(new MemKv()); const { jobId } = await jc.run('u1', 'x', 'No total', async (c) => { c.info('working'); });
    expect((await jc.get('u1', jobId)).progress).toBeNull();
  });
  it('records failures honestly and re-throws; blocked is its own outcome', async () => {
    const jc = new JobCenter(new MemKv()); await expect(jc.run('u1', 'x', 'Boom', async () => { throw new Error('disk full'); })).rejects.toThrow('disk full');
    expect((await jc.list('u1'))[0]).toMatchObject({ status: 'failed' }); const b = await jc.run('u1', 'x', 'Blocked', async () => ({ blocked: 'needs a GPU' })); expect((await jc.get('u1', b.jobId)).status).toBe('blocked');
    expect((await jc.get('u1', b.jobId)).events.at(-1)!.message).toMatch(/needs a GPU/);
  });
  it('enforces ownership', async () => { const jc = new JobCenter(new MemKv()); const { jobId } = await jc.run('u1', 'x', 't', async () => 1); await expect(jc.get('u2', jobId)).rejects.toThrow(/not found/); expect(await jc.list('u2')).toEqual([]); await expect(jc.requestCancel('u2', jobId)).rejects.toThrow(/not found/); });
  it('cancellation is cooperative: the producer sees it and the final state is cancelled', async () => {
    const jc = new JobCenter(new MemKv()); let seen = false; let id = '';
    const p = jc.run('u1', 'x', 'long', async (c) => { id = c.id; await new Promise((r) => setTimeout(r, 30)); seen = c.cancelled(); });
    await new Promise((r) => setTimeout(r, 5)); await jc.requestCancel('u1', id); await p; expect(seen).toBe(true); expect((await jc.get('u1', id)).status).toBe('cancelled');
  });
  it('after a restart, jobs left running are marked failed as interrupted (no ghost progress)', async () => {
    const kv = new MemKv(); const a = new JobCenter(kv); const id = await a.start('u1', 'x', 'orphan', 3); await a.flush();
    const b = new JobCenter(kv); expect(await b.markInterrupted()).toBe(1); const j = await b.get('u1', id); expect(j.status).toBe('failed'); expect(j.events.at(-1)!.message).toMatch(/restarted/);
  });
  it('bounds events per job', async () => { const jc = new JobCenter(new MemKv()); const { jobId } = await jc.run('u1', 'x', 'chatty', async (c) => { for (let i = 0; i < 400; i++) c.info('e' + i); }); expect((await jc.get('u1', jobId)).events.length).toBeLessThanOrEqual(300); });
});

describe('ArtifactStore', () => {
  it('stores, lists, opens and deletes a file for its owner only; integrity is verified on open', async () => {
    const dir = tmp(); const s = new ArtifactStore(new MemKv(), dir); const m = await s.put('u1', { name: 'notes.md', data: Buffer.from('# hi'), kind: 'doc', jobId: 'j1' });
    expect(m).toMatchObject({ name: 'notes.md', mime: 'text/markdown', preview: 'text', size: 4 }); expect((await s.list('u1', 'j1')).length).toBe(1); expect((await s.list('u2')).length).toBe(0);
    await expect(s.open('u2', m.id)).rejects.toThrow(/not found/i); const o = await s.open('u1', m.id); expect(fs.readFileSync(o.path, 'utf8')).toBe('# hi');
    fs.writeFileSync(o.path, 'tampered'); await expect(s.open('u1', m.id)).rejects.toThrow(/integrity/); await s.remove('u1', m.id); await expect(s.meta('u1', m.id)).rejects.toThrow(); expect(fs.existsSync(o.path)).toBe(false);
  });
  it('sanitises names and cannot be steered outside its folder', async () => {
    expect(safeName('../../etc/passwd')).toBe('passwd'); expect(safeName('a/b\\c.PNG')).toBe('c.png'); expect(safeName('re<port>:*?.md')).toBe('report.md'); expect(safeName('..hidden.txt')).toBe('hidden.txt');
    const dir = tmp(); const s = new ArtifactStore(new MemKv(), dir); const m = await s.put('u1', { name: '../../evil.txt', data: Buffer.from('x'), kind: 'k' }); expect(m.name).toBe('evil.txt');
    const o = await s.open('u1', m.id); expect(path.resolve(o.path).startsWith(path.resolve(dir))).toBe(true); await expect(s.open('u1', '../../etc/passwd')).rejects.toThrow(/not found/i);
  });
  it('rejects unlisted types, content that does not match the type, binary text, empty and oversize files', async () => {
    const s = new ArtifactStore(new MemKv(), tmp());
    await expect(s.put('u1', { name: 'run.exe', data: Buffer.from('MZ'), kind: 'k' })).rejects.toThrow(/not allowed/); await expect(s.put('u1', { name: 'fake.png', data: Buffer.from('<html>'), kind: 'k' })).rejects.toThrow(/does not look like/);
    await expect(s.put('u1', { name: 'a.txt', data: Buffer.from([65, 0, 66]), kind: 'k' })).rejects.toThrow(/binary/); await expect(s.put('u1', { name: 'a.txt', data: Buffer.alloc(0), kind: 'k' })).rejects.toThrow(/empty/);
    await expect(s.put('u1', { name: 'big.txt', data: Buffer.alloc(LIMITS.maxFileBytes + 1, 97), kind: 'k' })).rejects.toThrow(/25 MB/); expect((await s.put('u1', { name: 'ok.png', data: png, kind: 'k' })).preview).toBe('image');
  });
  it('never marks HTML or SVG as previewable inline', async () => { const s = new ArtifactStore(new MemKv(), tmp()); expect((await s.put('u1', { name: 'a.html', data: Buffer.from('<script>alert(1)</script>'), kind: 'k' })).preview).toBe('none'); expect((await s.put('u1', { name: 'a.svg', data: Buffer.from('<svg onload=alert(1)/>'), kind: 'k' })).preview).toBe('none'); });
  it('enforces the per-user quota', async () => { const s = new ArtifactStore(new MemKv(), tmp()); const chunk = Buffer.alloc(20 * 1024 * 1024, 97); for (let i = 0; i < 12; i++) await s.put('u1', { name: `f${i}.txt`, data: chunk, kind: 'k' }); await expect(s.put('u1', { name: 'more.txt', data: chunk, kind: 'k' })).rejects.toThrow(/quota/); await s.put('u2', { name: 'other.txt', data: chunk, kind: 'k' }); }, 60000);
});
