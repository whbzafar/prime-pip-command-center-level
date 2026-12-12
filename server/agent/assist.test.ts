import { describe, expect, it } from 'vitest';
import { schedulerStats, __test } from './assist';

describe('assist scheduler (many users at once)', () => {
  it('caps upstream calls, queues the rest fairly, and drains the queue', async () => {
    const max = schedulerStats().max; const got: number[] = [];
    const all = Array.from({ length: max + 3 }, (_, i) => __test.acquire(5000).then(() => got.push(i)));
    await new Promise((r) => setTimeout(r, 10));
    expect(got.length).toBe(max); expect(schedulerStats().waiting).toBe(3);
    for (let i = 0; i < max + 3; i++) __test.release();
    await Promise.all(all);
    expect(got.length).toBe(max + 3); expect(got.slice(max)).toEqual([max, max + 1, max + 2]);
  });
  it('runs one user\'s messages in order while other users run in parallel', async () => {
    const order: string[] = []; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([
      __test.serial('a', async () => { await wait(30); order.push('a1'); }), __test.serial('a', async () => { order.push('a2'); }),
      __test.serial('b', async () => { order.push('b1'); }),
    ]);
    expect(order.indexOf('a1')).toBeLessThan(order.indexOf('a2')); expect(order[0]).toBe('b1');
  });
});

import { toOpenAi, toJsonSchema } from './assist';
describe('free-provider failover conversion', () => {
  it('converts tool schemas', () => { expect(toJsonSchema({ type: 'OBJECT', properties: { s: { type: 'STRING', enum: ['a'] } } })).toEqual({ type: 'object', properties: { s: { type: 'string', enum: ['a'] } } }); });
  it('pairs function calls with their results', () => {
    const m = toOpenAi('sys', [
      { role: 'user', parts: [{ text: 'show gold' }] },
      { role: 'model', parts: [{ functionCall: { name: 'show_chart', args: { symbol: 'XAUUSD' } } }] },
      { role: 'user', parts: [{ functionResponse: { name: 'show_chart', response: { output: { ok: 1 } } } }] },
    ]);
    expect(m[0]).toEqual({ role: 'system', content: 'sys' });
    expect(m[2].tool_calls[0].function).toEqual({ name: 'show_chart', arguments: '{"symbol":"XAUUSD"}' });
    expect(m[3]).toMatchObject({ role: 'tool', tool_call_id: m[2].tool_calls[0].id });
  });
});

describe('guest studio', () => {
  it('retries failed and incomplete responses without exposing tools', async () => {
    let n = 0;
    const client = { models: { async generateContent(request: any) {
      expect(request.config.tools).toBeUndefined();
      expect(request.contents).toEqual([{role:'user', parts:[{text:'game'}]}]);
      if (++n === 1) throw Error('temporary');
      return {text: n === 2 ? '<html>' : '<html>game</html>'};
    } } };
    expect(await __test.draftProject('offline', 'game', [client], [])).toBe('<html>game</html>');
    expect(n).toBe(3);
  });
  it('stops retrying when all outputs are incomplete', async () => {
    let n = 0;
    const client = {models:{async generateContent(){n++;return {text:'<html>'};}}};
    await expect(__test.draftProject('offline','game',[client,client],[])).rejects.toThrow('No complete draft');
    expect(n).toBe(3);
  });
});
