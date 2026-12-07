import { describe, expect, it, afterAll } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { assistRouter, setAssistDeps } from './assist';

const chunk = (parts: any[]) => ({ candidates: [{ content: { role: 'model', parts } }] });
const start = async (ai: any) => {
  setAssistDeps({ getAi: () => ai, requireStaff: async () => true, requireMember: async () => true });
  const app = express(); app.use('/api/agent', assistRouter);
  const server = await new Promise<import('node:http').Server>((r) => { const s = app.listen(0, () => r(s)); });
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/agent/assist/stream` };
};
const post = (url: string, role = 'student') => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, contents: [{ role: 'user', parts: [{ text: 'hello' }] }] }) });
const events = (t: string) => t.split('\n\n').map((b) => b.replace(/^data:\s*/, '')).filter(Boolean).map((b) => JSON.parse(b));
const servers: any[] = [];
afterAll(() => servers.forEach((s) => s.close()));

describe('POST /assist/stream', () => {
  it('streams text deltas and ends with one done event carrying the full reply', async () => {
    const ai = { models: { generateContentStream: async () => (async function* () { yield chunk([{ text: 'Hel' }]); yield chunk([{ text: 'lo there' }]); })() } };
    const { server, url } = await start(ai); servers.push(server);
    const r = await post(url);
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    const ev = events(await r.text());
    expect(ev.filter((e) => e.t).map((e) => e.t).join('')).toBe('Hello there');
    const done = ev.find((e) => e.done);
    expect(done.text).toBe('Hello there');
    expect(done.content.parts[0].text).toBe('Hello there');
  });

  it('returns function calls in the final event', async () => {
    const ai = { models: { generateContentStream: async () => (async function* () { yield chunk([{ functionCall: { name: 'open_category', args: { name: 'risk' } } }]); })() } };
    const { server, url } = await start(ai); servers.push(server);
    const done = events(await (await post(url)).text()).find((e) => e.done);
    expect(done.calls[0].name).toBe('open_category');
  });

  it('ends with an error event (never hangs) when every engine fails', async () => {
    const ai = { models: { generateContentStream: async () => { throw new Error('400 bad request'); } } };
    const { server, url } = await start(ai); servers.push(server);
    const ev = events(await (await post(url)).text());
    expect(ev[ev.length - 1].error).toBeTruthy();
  });
});
