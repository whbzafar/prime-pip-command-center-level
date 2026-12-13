import { parseRecipe } from './projectFlowEngine';
import { afterEach, expect, it, vi } from 'vitest';
import {
  filesOf,
  generate,
  kinds,
  request,
  runLanes,
  suggest,
  taskFor,
  verdict,
  webTarget,
} from './projectFlowEngine';
import { exportProject } from './projectExport';
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('keeps computer actions out of generation', () => {
  expect(suggest('build a website, video and logo')).toEqual(['site', 'image', 'video']);
  for (const k of kinds)
    expect(taskFor(k, 'demo', '').route).toMatch(/^(build|media\/(model|video|music|document|image))$/);
  expect(taskFor('sheet', 'sales', '').body.format).toBe('xlsx');
  expect(() => taskFor('site', 'a'.repeat(2100), '')).toThrow();
  expect(webTarget('open example.org/a')).toBe('https://example.org/a');
  for (const link of [
    'open javascript:alert(1)',
    'open https://pass@x.com',
    'visit file:///x',
    'open https://x.com and delete',
  ])
    expect(webTarget(link)).toBeUndefined();
});
it('does not trust missing tests or absent files', () => {
  expect(verdict({ ok: true })).toBe('No file returned');
  expect(filesOf({ artifacts: { bad: '../../x', bad2: '..' } })).toEqual([]);
  expect(verdict({ ok: true, bundled: 'x' })).toBe('Needs review');
  expect(verdict({ ok: true, bundled: 'x', checks: [{ name: 'smoke', ok: true }] })).toBe('Checks passed');
});
it('uses independent lanes and stops pending work', async () => {
  const events: string[] = [];
  const ctrl = new AbortController();
  await runLanes(['site', 'game', 'video', 'music'], ctrl.signal, async (k) => {
    events.push(k);
    await Promise.resolve();
    ctrl.abort();
  });
  expect(events).toEqual(['site', 'video']);
});
it('does not duplicate a post after a gateway error', async () => {
  const f = vi.fn().mockResolvedValue(new Response('', { status: 503 }));
  vi.stubGlobal('fetch', f);
  await expect(request('build', new AbortController().signal, {})).rejects.toThrow();
  expect(f).toHaveBeenCalledTimes(1);
});
it('recovers a polling failure without starting another job', async () => {
  vi.useFakeTimers();
  const f = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true, taskId: 'job' }))
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ok: true, state: 'done', result: { title: 'Solar' } }));
  vi.stubGlobal('fetch', f);
  const result = generate('video', 'solar science', '', new AbortController().signal, () => {});
  await vi.runAllTimersAsync();
  expect((await result).title).toBe('Solar');
  expect(f.mock.calls.map((c) => c[0])).toEqual([
    '/api/agent/core/media/video',
    '/api/agent/core/media/job',
    '/api/agent/core/media/job',
  ]);
});
it('saves files and a verified digest without prompts', async () => {
  const saved = new Map<string, Blob>();
  const root = {
    getDirectoryHandle: async () => ({
      getFileHandle: async (name: string) => ({
        createWritable: async () =>
          new WritableStream({
            write(chunk) {
              saved.set(name, new Blob([chunk]));
            },
          }),
        getFile: async () => saved.get(name),
      }),
    }),
  };
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        new Response('abc', { headers: { 'Content-Disposition': 'attachment; filename=example.pdf' } }),
      ),
  );
  const value = await exportProject(
    [{ kind: 'pdf', result: { artifacts: { pdf: 'id' } } }],
    root as any,
    new AbortController().signal,
  );
  expect(value.count).toBe(1);
  expect(await saved.get('manifest.json')!.text()).toContain('ba7816bf8f01cfea414140de5dae2223');
});

it('imports reviewed notes and known output types only', () => {
  const r = { version: 1, outputs: ['site', 'image'], notes: 'Indigo and white', command: 'ignored' };
  expect(parseRecipe(JSON.stringify(r))).toEqual({ items: r.outputs, notes: r.notes });
  for (const outputs of [['computer'], ['site', 'site'], [], ['../delete']])
    expect(() => parseRecipe(JSON.stringify({ ...r, outputs }))).toThrow();
});
