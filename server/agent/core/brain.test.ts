import { describe, it, expect } from 'vitest';
import { ModelRouter, type ModelAdapter } from './modelRouter';
import { crossCheck } from './brain';
import { registerFreeProviders, PROVIDERS, openAiCompatAdapter } from './providers';

const fake = (id: string, provider: string, answer: (p: string) => string, tier: 1 | 2 | 3 = 2): ModelAdapter => ({ id, provider, tier, local: false, contextTokens: 100_000, vision: false, json: true, costPer1kUsd: 0, complete: async (r) => answer(r.prompt) });
const judge = (agree: boolean, answer = 'fixed answer') => (p: string) => JSON.stringify({ agree, issues: agree ? [] : ['A said 5, correct value is 4'], answer });

describe('Prime brain cross-check', () => {
  it('reports single_model honestly when only one model exists', async () => {
    const r = new ModelRouter(); r.register(fake('a:1', 'a', () => '4')); const x = await crossCheck(r, { prompt: '2+2' });
    expect(x.agreement).toBe('single_model'); expect(x.issues[0]).toMatch(/not independently checked/);
  });
  it('uses a different provider for the second opinion and a third model as judge', async () => {
    const seen: string[] = []; const r = new ModelRouter();
    r.register(fake('a:1', 'a', (p) => { seen.push('a'); return /ANSWER A/.test(p) ? judge(true)(p) : '4'; }));
    r.register(fake('b:1', 'b', () => { seen.push('b'); return '4'; })); r.register(fake('c:1', 'c', (p) => { seen.push('c'); return judge(true)(p); }));
    const x = await crossCheck(r, { prompt: '2+2' }); expect(x.agreement).toBe('agree'); expect(new Set(x.models).size).toBe(3); expect(seen).toEqual(['a', 'b', 'c']);
  });
  it('reconciles a disagreement and lists the concrete errors', async () => {
    const r = new ModelRouter(); r.register(fake('a:1', 'a', () => '5')); r.register(fake('b:1', 'b', () => '4')); r.register(fake('c:1', 'c', judge(false, 'The answer is 4.')));
    const x = await crossCheck(r, { prompt: '2+2' }); expect(x).toMatchObject({ agreement: 'reconciled', text: 'The answer is 4.' }); expect(x.issues[0]).toMatch(/correct value is 4/);
  });
  it('structured answers that match exactly need no judge', async () => {
    let calls = 0; const s = { type: 'object', required: ['n'], properties: { n: { type: 'number' } } } as any; const r = new ModelRouter();
    r.register(fake('a:1', 'a', () => { calls++; return '{"n":4}'; })); r.register(fake('b:1', 'b', () => { calls++; return '{ "n": 4 }'; }));
    const x = await crossCheck(r, { prompt: 'n', schema: s }); expect(x.agreement).toBe('agree'); expect(calls).toBe(2);
  });
  it('fails over when a provider errors', async () => {
    const r = new ModelRouter(); r.register(fake('a:1', 'a', () => { throw new Error('HTTP 503'); })); r.register(fake('b:1', 'b', () => 'ok'));
    const x = await r.route({ prompt: 'hi' }); expect(x.model).toBe('b:1'); expect(x.attempts[0]).toMatchObject({ ok: false });
  });
});

describe('free providers', () => {
  it('registers only providers whose key or URL is present and lists the rest without secrets', () => {
    const r = new ModelRouter(); const out = registerFreeProviders(r, { GROQ_API_KEY: 'k-secret-value', LOCAL_LLM_URL: 'http://10.0.0.2:11434/v1/chat/completions' });
    expect(out.registered.some((m) => m.startsWith('groq:'))).toBe(true); expect(out.registered.some((m) => m.startsWith('local:'))).toBe(true);
    expect(out.missing.map((m) => m.needs)).toEqual(['OPENROUTER_API_KEY']); expect(JSON.stringify(out)).not.toMatch(/k-secret-value/);
  });
  it('model lists can be overridden from the environment', () => { const r = new ModelRouter(); expect(registerFreeProviders(r, { GROQ_API_KEY: 'k', GROQ_MODELS: 'x-model,y-model' }).registered).toEqual(['groq:x-model', 'groq:y-model']); });
  it('speaks the OpenAI-compatible protocol and surfaces HTTP errors', async () => {
    const calls: any[] = []; const p = PROVIDERS.find((x) => x.id === 'groq')!;
    const ok = openAiCompatAdapter(p, p.models[0], { GROQ_API_KEY: 'k' }, (async (u: string, i: any) => { calls.push({ u, i }); return new Response(JSON.stringify({ choices: [{ message: { content: ' hi ' } }] })); }) as any);
    expect(await ok.complete({ prompt: 'q', system: 's' })).toBe('hi'); const b = JSON.parse(calls[0].i.body); expect(b.messages[0]).toEqual({ role: 'system', content: 's' }); expect(calls[0].i.headers.Authorization).toBe('Bearer k');
    const bad = openAiCompatAdapter(p, p.models[0], { GROQ_API_KEY: 'k' }, (async () => new Response('limit', { status: 429 })) as any); await expect(bad.complete({ prompt: 'q' })).rejects.toThrow(/HTTP 429/);
  });
});

it('starts independent checks together and keeps a successful answer when the first fails',async()=>{
 const r=new ModelRouter()
 let release!:()=>void
 const ready=new Promise<void>(resolve=>{release=resolve})
 r.register({...fake('one','a',()=>''),complete:async()=>{await ready;throw Error('offline')}})
 r.register(fake('two','b',()=>{release();return 'working'}))
 expect(await crossCheck(r,{prompt:'test'})).toMatchObject({agreement:'single_model',text:'working',models:['two']})
})
