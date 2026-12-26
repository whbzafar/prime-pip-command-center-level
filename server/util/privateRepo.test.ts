import { describe, expect, it } from 'vitest';
import { withPrivateRepo } from './privateRepo';

const REPO = 'whbzafar/prime-pip-command-center-level';
const run = (token: string) => {
  const calls: Array<[string, string | null]> = [];
  const base = (async (url: any, init?: any) => {
    calls.push([String(url), new Headers(init?.headers).get('Authorization')]);
    return String(url).includes('/releases/tags/')
      ? Response.json({ assets: [{ name: 'levels.json', url: 'https://api.github.com/asset/1' }] })
      : new Response('{}');
  }) as typeof fetch;
  return { calls, f: withPrivateRepo(base, () => token) };
};

describe('private repository feeds', () => {
  it('signs raw files', async () => {
    const { calls, f } = run('t');
    await f(`https://raw.githubusercontent.com/${REPO}/yields-data/yields.json`);
    expect(calls[0][1]).toBe('Bearer t');
  });
  it('resolves release assets through the API', async () => {
    const { calls, f } = run('t');
    await f(`https://github.com/${REPO}/releases/download/sbt-levels/levels.json?minute=1`);
    expect(calls[1]).toEqual(['https://api.github.com/asset/1', 'Bearer t']);
    expect((await f(`https://github.com/${REPO}/releases/download/sbt-levels/missing.json`)).status).toBe(404);
  });
  it('never sends the token elsewhere, and does nothing without one', async () => {
    const a = run('t');
    await a.f('https://example.com/x');
    const b = run('');
    await b.f(`https://raw.githubusercontent.com/${REPO}/yields-data/yields.json`);
    expect([a.calls[0][1], b.calls[0][1]]).toEqual([null, null]);
  });
});
