import { describe, expect, it, vi } from 'vitest';
import { MethodLibrary, stems } from './methods';
import { ModelTeam } from './modelTeam';
import { ModelBusy, ModelRouter, type ModelAdapter, type ModelRequest } from './modelRouter';
import { shorten, validate } from './schema';
import { dropStrangeLinks, fairMark, plainCites, plainFaults, withPlain, PRO_CALLS, proNote, ProStudio, type Expert } from './pro';
import { MemKv } from './persist';
import { joinParts, openAiCompatAdapter, PROVIDERS } from './providers';

const lib = new MethodLibrary('data');
const model = (id: string, maker: string, complete: (q: ModelRequest) => Promise<string> | string, more: Partial<ModelAdapter> = {}): ModelAdapter => ({ id, provider: maker, maker, tier: 3, local: false, contextTokens: 100_000, vision: false, json: true, costPer1kUsd: 0, complete: async (q) => complete(q), ...more });
const expert: Expert = { id: 'writer', name: 'the writer', who: 'an author', methods: ['article-writing'], research: false };
const BRIEF = { title: 'Letter', deliverable: 'A letter', must: ['It names the account.'], length: 'medium', parts: [], look_up: ['gold price'], methods: ['letters-and-applications', 'made-up-method'] };
const body = (s: string) => `${s} ${'This sentence carries real content for the reader. '.repeat(12)}`.trim();
interface Play { brief?: any; draft?: (q: ModelRequest, who: string) => string; review?: (q: ModelRequest, n: number) => any; improve?: (q: ModelRequest) => string }
function studio(play: Play, kv = new MemKv(), deps: any = {}) {
  const calls: { who: string; kind: string; q: ModelRequest }[] = []; let reviews = 0;
  const say = (who: string) => (q: ModelRequest) => { const kind = /^You prepare a piece of work/.test(q.system!) ? 'plan' : /^You are a senior professional who judges|strict senior reviewer/.test(q.system!) ? 'review' : /improving existing work|You improve a finished answer/.test(q.system!) ? 'improve' : 'write'; calls.push({ who, kind, q });
    return kind === 'plan' ? JSON.stringify(play.brief ?? BRIEF) : kind === 'review' ? JSON.stringify((play.review ?? (() => ({ best: 'A', borrow: [], works: [{ id: 'A', mark: 5, faults: [{ where: 'real content', what: 'General.', fix: 'Name the account number that the person gave.', must: true }] }, { id: 'B', mark: 4, faults: [] }].slice(0, /WORK B/.test(q.prompt) ? 2 : 1) })))(q, ++reviews)) : kind === 'improve' ? (play.improve ?? (() => body('IMPROVED')))(q) : (play.draft ?? ((_q, w) => body(`Draft by ${w}.`)))(q, who); };
  const router = new ModelRouter(); router.register(model('gemini:gemini-3.8-flash', 'Google', say('Google'))); router.register(model('openrouter:z-ai/glm-5.3:free', 'Z.ai', say('Z.ai'))); router.register(model('groq:openai/gpt-oss-120b', 'OpenAI', say('OpenAI'))); router.register(model('openrouter:nvidia/nemotron-3-ultra', 'NVIDIA', say('NVIDIA')));
  const team = new ModelTeam(router, () => kv, async () => undefined); return { pro: new ProStudio({ team, methods: lib, kv: () => kv, ...deps }), calls, team, kv, router };
}

describe('the library of working methods', () => {
  it('holds about 200 methods with a licence and no names of AI companies', async () => {
    expect(lib.size).toBeGreaterThan(180); for (const m of lib.list()) { expect(['MIT', 'Apache-2.0', 'own']).toContain(m.licence); expect(m.about.length, m.id).toBeGreaterThan(20); } expect(lib.source?.url).toBe('https://github.com/affaan-m/ecc');
    for (const id of ['article-writing', 'risk-and-position-size', 'code-reviewer', 'frontend-design-direction']) { const t = await lib.excerpt(id, 'quality', 3000); expect(t.length, id).toBeGreaterThan(400); expect(t.length).toBeLessThanOrEqual(3000); expect(t).not.toMatch(/\b(Claude|OpenAI|Anthropic|Gemini|GPT|MCP)\b/); }
  });
  it('finds what fits, in English and Roman Urdu, and nothing for nonsense', () => {
    const top = (q: string) => lib.find(q, 3).map((x) => x.method.id); expect(top('Is this rental contract risky?')[0]).toBe('reading-contracts'); expect(top('PPSC exam ki tayyari ka plan')[0]).toBe('exam-preparation'); expect(top('neon snake game')[0]).toBe('game-design'); expect(top('lot size calculator for gold')[0]).toBe('risk-and-position-size'); expect(top('asdf qwer zzz')).toEqual([]); expect(stems('strategies')).toEqual(stems('strategy'));
  });
  it('works without its files instead of breaking', async () => { const none = new MethodLibrary('/nowhere'); expect(none.size).toBe(0); expect(none.find('gold')).toEqual([]); expect(await none.excerpt('x', 'y')).toBe(''); });
});

describe('the model team', () => {
  const setup = (over: Record<string, (q: ModelRequest) => Promise<string> | string> = {}) => { const asked: string[] = []; const waits: number[] = []; const r = new ModelRouter(); for (const [id, maker] of [['gemini:gemini-3.8-flash', 'Google'], ['openrouter:z-ai/glm-5.3:free', 'Z.ai'], ['groq:openai/gpt-oss-120b', 'OpenAI'], ['groq:qwen/qwen3.8-27b', 'Alibaba']]) r.register(model(id, maker, (q) => { asked.push(id); return over[id] ? over[id](q) : 'ok'; })); return { t: new ModelTeam(r, () => new MemKv(), async (ms) => { waits.push(ms); }), asked, waits, r }; };
  it('gives each job to the model that is best at it, and keeps reviewers independent of the writer', async () => {
    const { t } = setup(); expect((await t.ask('code', { prompt: 'x' })).maker).toBe('Z.ai'); expect((await t.ask('write', { prompt: 'x' })).maker).toBe('Google'); expect((await t.ask('review', { prompt: 'x' })).maker).toBe('OpenAI'); expect((await t.ask('review', { prompt: 'x' }, { avoid: ['OpenAI'] })).maker).toBe('Alibaba');
    expect((await t.ask('review', { prompt: 'x' }, { avoid: ['OpenAI', 'Alibaba', 'Google', 'Z.ai'] })).text).toBe('ok'); // nobody else is there: better a review by the same company than none
  });
  it('waits a few seconds for a strong model instead of giving the work to a weak one, but not for a used-up day', async () => {
    let n = 0; const { t, asked, waits, r } = setup({ 'openrouter:z-ai/glm-5.3:free': () => { if (!n++) throw new ModelBusy('HTTP 429', 30); return 'code'; } }); const orig = r.restLeft.bind(r); let looked = 0; r.restLeft = (id) => (/glm/.test(id) && looked++ > 3 ? 0 : orig(id));
    expect((await t.ask('code', { prompt: 'x' })).text).toMatch(/ok|code/); expect(asked[0]).toMatch(/glm/);
    const all = setup(Object.fromEntries(['gemini:gemini-3.8-flash', 'openrouter:z-ai/glm-5.3:free', 'groq:openai/gpt-oss-120b', 'groq:qwen/qwen3.8-27b'].map((id) => [id, () => { throw new ModelBusy('daily limit', 3_600_000); }]))); await expect(all.t.ask('write', { prompt: 'x' })).rejects.toThrow(/No AI model could do this now/); expect(all.waits.every((w) => w < 66_000)).toBe(true); expect(waits.length).toBeLessThan(10);
  });
  it('starts a second model beside a silent one and takes the first good answer', async () => {
    const { t, asked } = setup({ 'groq:openai/gpt-oss-120b': () => new Promise<string>(() => undefined) }); const t0 = Date.now(); const r = await t.ask('review', { prompt: 'x' }, { hedge: 60 }); expect(r.maker).not.toBe('OpenAI'); expect(Date.now() - t0).toBeLessThan(2000); expect(asked).toHaveLength(2);
    const quick = setup(); await quick.t.ask('review', { prompt: 'x' }, { hedge: 60 }); expect(quick.asked).toHaveLength(1);
  });
  it('never lets a model judge its own text, but takes another one of the same company before nobody', async () => {
    const r = new ModelRouter(); r.register(model('gemini:gemini-3.8-flash', 'Google', () => 'a')); r.register(model('gemini:gemma-4-31b-it', 'Google', () => 'b')); const t = new ModelTeam(r, undefined, async () => undefined); expect((await t.ask('review', { prompt: 'x' }, { avoid: ['Google'], not: ['gemini:gemini-3.8-flash'] })).model).toBe('gemini:gemma-4-31b-it'); await expect(t.ask('review', { prompt: 'x' }, { not: ['gemini:gemini-3.8-flash', 'gemini:gemma-4-31b-it'] })).rejects.toThrow(/No AI model is free/);
  });
  it('a model that fails at long work is asked last for a while', async () => { const { t, asked } = setup({ 'gemini:gemini-3.8-flash': () => { throw new Error('timed out'); } }); await t.ask('write', { prompt: 'x' }); expect(asked[0]).toMatch(/gemini/); asked.length = 0; await t.ask('write', { prompt: 'x' }); expect(asked[0]).not.toMatch(/gemini/); });
  it('a model that gets bad marks here moves down, one with good marks moves up', async () => {
    const { t } = setup(); await t.ready(); for (let i = 0; i < 4; i++) { t.mark('write', 'gemini:gemini-3.8-flash', 3); t.mark('write', 'groq:openai/gpt-oss-120b', 9.5); } expect(t.average('write', 'gemini:gemini-3.8-flash')).toBe(3); expect((await t.ask('write', { prompt: 'x' })).maker).not.toBe('Google'); expect(t.report().find((x) => /gpt-oss-120b/.test(x.id))?.marks[0]).toMatchObject({ job: 'Writing', average: 9.5, works: 4 });
  });
});

describe('Prime Pro', () => {
  it('writes twice, has it reviewed by others, improves it and says honestly what was checked', async () => {
    const { pro, calls } = studio({ review: (q) => (/IMPROVED/.test(q.prompt) ? { works: [{ id: 'A', mark: 8.5, faults: [] }] } : { best: 'B', borrow: ['the table'], works: [{ id: 'A', mark: 5, faults: [{ where: 'x', what: 'General.', fix: 'Be specific here.', must: true }] }, { id: 'B', mark: 7, faults: [{ where: 'real content', what: 'The account is missing.', fix: 'Name account 4417 in the first line.', must: true }] }] }) }); const seen: string[] = [];
    const r = await pro.work({ userId: 'u', goal: 'Write a letter to my bank about account 4417', expert, say: (a) => seen.push(a) });
    const writers = calls.filter((c) => c.kind === 'write'); expect(writers).toHaveLength(2); expect(new Set(writers.map((c) => c.who)).size).toBe(2); const reviewers = calls.filter((c) => c.kind === 'review'); for (const c of reviewers.slice(0, 2)) expect(writers.map((w) => w.who)).not.toContain(c.who); expect(new Set(reviewers.slice(0, 2).map((c) => c.who)).size).toBe(2);
    const fix = calls.find((c) => c.kind === 'improve')!; expect(fix.q.prompt).toContain('Name account 4417'); expect(fix.q.prompt).toContain(writers[1].who === 'Z.ai' ? 'Draft by Z.ai' : 'Draft by'); expect(r).toMatchObject({ first: 7, final: 8.5, left: [] }); expect(r.text).toMatch(/^IMPROVED/); expect(r.methods.map((m) => m.id)).toEqual(['letters-and-applications', 'article-writing']); expect(r.calls).toBeLessThanOrEqual(8); expect(seen).toEqual(['Understood the task', 'Wrote a first version', 'Reviewed', 'Improved']); expect(proNote(r)).toBe('Reviewed and improved: 7.0 → 8.5 of 10.');
  });
  it('never replaces good work with a worse or shorter version', async () => {
    const worse = studio({ review: (q) => ({ best: 'A', works: [{ id: 'A', mark: /IMPROVED/.test(q.prompt) ? 3 : 6, faults: [{ what: 'x', fix: 'Do this better please.', must: true }] }] }) }); const a = await worse.pro.work({ userId: 'u', goal: 'Write a letter to my bank', expert }); expect(a.text).toMatch(/^Draft by/); expect(a.final).toBe(6); expect(a.left).toContain('x');
    const short = studio({ improve: () => 'Too short.' }); const b = await short.pro.work({ userId: 'u', goal: 'Write a letter to my bank', expert }); expect(b.text).toMatch(/^Draft by/); expect(b.left.join()).toMatch(/cut short/);
  });
  it('long work is written part by part, and only the parts with faults are written again', async () => {
    const parts = ['Audience', 'Topics', 'Weekly plan', 'Numbers', 'Risks'].map((title) => ({ title, job: `about ${title}` })); const { pro, calls } = studio({ brief: { ...BRIEF, length: 'long', parts }, draft: (q) => { const p = /Write ONLY part \d+: "([^"]+)"/.exec(q.prompt)![1]; return `## ${p}\nOnly-${p}: ${'detail with substance and numbers 12 '.repeat(70)}`; }, review: (q) => ({ works: [{ id: 'A', mark: /REWRITTEN/.test(q.prompt) ? 9 : 6, faults: /REWRITTEN/.test(q.prompt) ? [] : [{ where: 'Only-Topics:', what: 'No examples.', fix: 'Add ten titles.', must: true }] }] }), improve: (q) => { expect(q.prompt).toContain('THIS PART\n## Topics'); return `## Topics\nREWRITTEN ${'better detail with substance and numbers 12 '.repeat(70)}`; } });
    const r = await pro.work({ userId: 'u', goal: 'A 90-day plan for my channel', expert }); expect(calls.filter((c) => c.kind === 'write')).toHaveLength(5); expect(calls.filter((c) => c.kind === 'improve')).toHaveLength(1); for (const p of parts) expect(r.text).toContain(`## ${p.title}`); expect(r.text).toContain('REWRITTEN'); expect(r.text).toContain('Only-Risks'); expect(r.calls).toBeLessThanOrEqual(PRO_CALLS); expect(r.final).toBe(9);
  });
  it('looks things up, numbers the sources and lists only the ones that were used', async () => {
    const { pro, calls } = studio({ draft: () => body('Gold rose 2% [1].'), review: () => ({ works: [{ id: 'A', mark: 9, faults: [] }, { id: 'B', mark: 8, faults: [] }] }) }, new MemKv(), { search: async () => ({ summary: 'Gold rose.', results: [{ title: 'Star', url: 'https://c.com/3' }, { title: 'One', url: 'https://a.com/1' }, { title: 'Two', url: 'https://b.com/2' }] }), open: async (url: string) => ({ title: url.slice(8, 13), url, text: /c\.com/.test(url) ? 'A musician from Texas talks about his band. '.repeat(12) : 'About gold price: gold rose 2 percent on Tuesday. '.repeat(12) }) });
    const r = await pro.work({ userId: 'u', goal: 'What moved gold?', expert: { ...expert, research: true } }); expect(calls.find((c) => c.kind === 'write')!.q.prompt).toMatch(/<<<UNTRUSTED[\s\S]*\[1\] a\.com[\s\S]*\[2\] b\.com/); expect(r.text).toMatch(/## Sources\n\[1\] a\.com: https:\/\/a\.com\/1$/); expect(r.sources).toHaveLength(2);
    const none = studio({}, new MemKv(), { search: async () => { throw new Error('offline'); }, open: async () => { throw new Error('x'); } }); expect((await none.pro.work({ userId: 'u', goal: 'What moved gold?', expert: { ...expert, research: true } })).left.join()).toMatch(/No web source could be opened/);
  });
  it('with a single model it reviews its own text and says so', async () => {
    const one = new ModelRouter(); one.register(model('groq:openai/gpt-oss-120b', 'OpenAI', (q) => (/judges the work/.test(q.system!) ? JSON.stringify({ works: [{ id: 'A', mark: /IMPROVED/.test(q.prompt) ? 8 : 5, faults: /IMPROVED/.test(q.prompt) ? [] : [{ what: 'General.', fix: 'Name the account in the first line.', must: true }] }] }) : /improving existing work/.test(q.system!) ? body('IMPROVED') : q.schema ? JSON.stringify(BRIEF) : body('Draft.'))));
    const r = await new ProStudio({ team: new ModelTeam(one, undefined, async () => undefined), methods: lib }).work({ userId: 'u', goal: 'Write a letter to my bank', expert }); expect(r.text).toMatch(/^IMPROVED/); expect(r).toMatchObject({ first: 5, final: 8 }); expect(proNote(r)).toMatch(/the model that wrote this also reviewed it/);
  });
  it('hands over no made-up source numbers, even when every model leaves them in', async () => {
    const s = studio({ draft: () => body('Many people search for gold [1].'), improve: () => body('IMPROVED Many people search for gold [1].') }); const r = await s.pro.work({ userId: 'u', goal: 'A plan for my channel', expert }); expect(r.text).not.toContain('[1]'); expect(r.left.join()).toMatch(/made-up source numbers/); expect(s.calls.find((c) => c.kind === 'write')!.q.system).toMatch(/There are NO sources/); expect(s.calls.find((c) => c.kind === 'review')!.q.prompt).toMatch(/none: every statistic/);
  });
  it('remembers a fault that came up twice, for this person only', async () => {
    const kv = new MemKv(); const s = studio({}, kv); await s.pro.work({ userId: 'u', goal: 'Write a letter to my bank', expert }); await s.pro.work({ userId: 'u', goal: 'Write a letter to my landlord', expert }); s.calls.length = 0; await s.pro.work({ userId: 'u', goal: 'Write a letter to my school', expert }); expect(s.calls.find((c) => c.kind === 'write')!.q.prompt).toMatch(/FAULTS FROM EARLIER WORK, NOT AGAIN\n- Name the account number/);
    s.calls.length = 0; await s.pro.work({ userId: 'somebody-else', goal: 'Write a letter to my school', expert }); expect(s.calls.find((c) => c.kind === 'write')!.q.prompt).not.toMatch(/FAULTS FROM EARLIER WORK/);
  });
  it('goes on with one model and says that nobody reviewed it; stops when told to', async () => {
    const r = new ModelRouter(); r.register(model('gemini:gemini-3.8-flash', 'Google', (q) => { if (q.schema) throw new Error('no json today'); return body('Only version.'); })); const pro = new ProStudio({ team: new ModelTeam(r, undefined, async () => undefined), methods: lib }); const out = await pro.work({ userId: 'u', goal: 'Write a letter to my bank', expert }); expect(out.text).toMatch(/^Only version/); expect(out.final).toBeNull(); expect(proNote(out)).toMatch(/No second model was free to review this/);
    const ac = new AbortController(); ac.abort(); await expect(studio({}).pro.work({ userId: 'u', goal: 'Write a letter', expert, signal: ac.signal })).rejects.toThrow(/Stopped/);
  });
  it('polishing keeps to the evidence: a version with a new link is thrown away', async () => {
    const t = { userId: 'u', goal: 'Why did gold rise?', expert, known: 'read_url: Gold rose 2% https://a.com/1', answer: body('Gold rose 2%, see https://a.com/1') }; const ok = studio({ improve: () => body('Better: gold rose 2%, see https://a.com/1') }); expect((await ok.pro.polish(t)).text).toMatch(/^Better/); const bad = studio({ improve: () => body('Better, see https://invented.example/9') }); expect((await bad.pro.polish(t)).text).toBe(t.answer);
  });
  it('brings source numbers into one form, so that none gets lost', () => {
    expect(plainCites('Free 【3】 and 【2†L4-L6】, both [3, 4]; the list [7, 9]; see [5](https://a.com) and [1, 2](x).', 4)).toBe('Free [3] and [2], both [3][4]; the list [7, 9]; see [5](https://a.com) and [1, 2](x).');
    expect(plainCites('Run `a = [1, 2]` or\n```js\nconst a = [1, 2];\n```\nas in [1, 2].', 2)).toBe('Run `a = [1, 2]` or\n```js\nconst a = [1, 2];\n```\nas in [1][2].'); expect(plainCites('[1, 2]', 0)).toBe('[1, 2]');
  });
  it('says so when nobody was free to look at the improved version', async () => {
    const { pro } = studio({ review: (q) => { if (/IMPROVED/.test(q.prompt)) throw new Error('busy'); return { best: 'A', works: [{ id: 'A', mark: 6, faults: [{ what: 'x', fix: 'Do this better please.', must: true }] }] }; } }); const r = await pro.work({ userId: 'u', goal: 'Write a letter to my bank', expert }); expect(r.text).toMatch(/^IMPROVED/); expect(proNote(r)).toMatch(/no reviewer was free to mark the new version/);
  });
  it('does not hand over a refusal as finished work', () => {
    const o = { goal: 'Briefing on the Fed', sources: [], length: 'medium' as const }; const bad = plainFaults('I’m unable to provide a factual briefing because the information does not exist in any verifiable source at this time.', o); expect(bad[0].what).toMatch(/refuses/); expect(withPlain(10, bad)).toBe(2); expect(withPlain(9, [])).toBe(9);
    expect(plainFaults('A short plan.', { ...o, parts: 5 }).map((f) => f.what).join()).toMatch(/Only 3 words/); expect(plainFaults('Dear Sir, thank you.', o)).toEqual([]);
  });
  it('a request that is too long for a model goes elsewhere, and the next long one does not even try it', async () => {
    const { openAiCompatAdapter, PROVIDERS } = await import('./providers'); const groq = PROVIDERS.find((p) => p.id === 'groq')!; let asked = 0; const r = new ModelRouter(); r.register(model('gemini:gemini-helium', 'Google', () => 'long ok'));
    r.register(openAiCompatAdapter(groq, groq.models[0], { GROQ_API_KEY: 'k' }, (async () => { asked++; return new Response('{"error":{"message":"Request too large for model `openai/gpt-oss-120b` on tokens per minute (TPM): Limit 8000, Requested 9400"}}', { status: 413 }); }) as any)); const t = new ModelTeam(r, undefined, async () => undefined); const long = { prompt: 'word '.repeat(5400) };
    expect((await t.ask('review', long)).text).toBe('long ok'); expect((await t.ask('review', long)).text).toBe('long ok'); expect(asked).toBe(1); expect(r.able({ prompt: 'short' }).map((a) => a.id)).toContain('groq:openai/gpt-oss-120b'); expect(r.restLeft('groq:openai/gpt-oss-120b')).toBe(0);
  });
  it('a service that is busy every time is asked less and less often', async () => {
    const r = new ModelRouter(); let busy = true; r.register(model('openrouter:x:free', 'X', () => { if (busy) throw new ModelBusy('too many requests', 60_000); return 'ok'; })); const now = Date.now(); const clock = vi.spyOn(Date, 'now'); let t = now; clock.mockImplementation(() => t); try {
      const rests: number[] = []; for (let i = 0; i < 7; i++) { await r.route({ prompt: 'x' }).catch(() => undefined); rests.push(r.restLeft('openrouter:x:free') / 60_000); t += r.restLeft('openrouter:x:free') + 1; } expect(rests).toEqual([1, 2, 4, 8, 16, 30, 30]); busy = false; expect((await r.route({ prompt: 'x' })).text).toBe('ok'); busy = true; await r.route({ prompt: 'x' }).catch(() => undefined); expect(r.restLeft('openrouter:x:free')).toBe(60_000);
    } finally { clock.mockRestore(); }
  });
  it('a remark that is too long is shortened, and a failed JSON switch is tried once without it', async () => {
    const { openAiCompatAdapter, PROVIDERS } = await import('./providers'); const groq = PROVIDERS.find((p) => p.id === 'groq')!; const bodies: any[] = []; const r = new ModelRouter(); const schema = { type: 'object', required: ['a'], properties: { a: { type: 'string', maxLength: 10 }, l: { type: 'array', maxItems: 1, items: { type: 'number' } } } } as const;
    r.register(openAiCompatAdapter(groq, groq.models[0], { GROQ_API_KEY: 'k' }, (async (_u: string, i: any) => { const b = JSON.parse(i.body); bodies.push(b); return b.response_format ? new Response('{"error":{"message":"Failed to generate JSON. Please adjust your prompt.","code":"json_validate_failed"}}', { status: 400 }) : new Response(JSON.stringify({ choices: [{ message: { content: '{"a":"much too long for this","l":[1,2]}' } }] })); }) as any));
    expect((await new ModelTeam(r, undefined, async () => undefined).ask('review', { prompt: 'x', schema: schema as any })).json).toEqual({ a: 'much too …', l: [1] }); expect(bodies.map((b) => !!b.response_format)).toEqual([true, false]); await expect(r.route({ prompt: 'x', schema: schema as any })).rejects.toThrow(/too long/);
  });
  it('sees gaps, invented links, wrong source numbers and cut-off text by itself; a kind mark does not hide faults', () => {
    const o = { goal: 'Write a guide', sources: [{ url: 'https://a.com/1' }], length: 'medium' as const }; const what = (t: string, more = {}) => plainFaults(t, { ...o, ...more }).map((f) => f.what).join(' | '); expect(what('Good text, see https://a.com/1 [1].')).toBe(''); expect(what('Contact [insert name here].')).toMatch(/gap/); expect(what('See https://made-up.example/study/2026.')).toMatch(/not opened/); expect(what('Proven [7].')).toMatch(/do not exist/); expect(what('“XAUUSD outlook” has 1,000 searches a month [1].', { sources: [] })).toMatch(/do not exist/); expect(what('According to Google Trends, interest doubled.', { sources: [] })).toMatch(/not opened/); expect(what('As you wrote in [1], it is fine.', { sources: [], goal: 'Improve my text: see [1]' })).toBe(''); expect(what('```js\nconst a = 1;')).toMatch(/not closed/); expect(what(`${'word '.repeat(80)}and then the`)).toMatch(/stops in the middle/); expect(what(`${'A sentence. '.repeat(40)}\n\nYours,\nWahab Zafar`)).toBe(''); expect(what(`${'A sentence. '.repeat(40)}\nMore about this is on the page of the company: https://a.com/1`)).toBe('');
    expect(dropStrangeLinks('See [the study](https://made-up.example/x/1) and https://a.com/1 and https://fx.example/deep/page.', '', o.sources)).toBe('See the study (made-up.example) and https://a.com/1 and fx.example.'); expect(what('Short.', { length: 'long' })).toMatch(/Only 1 words/); expect(what('This is English only.', { goal: 'سونے کے بارے میں ایک مضمون لکھو' })).toMatch(/Urdu or Arabic/); expect(what('Dear [Name], …', { goal: 'Write a letter template' })).toBe('');
    expect(fairMark(9.5, [])).toBe(9.5); expect(fairMark(9, [{ must: true }, { must: true }, { must: false }])).toBe(7.9); expect(fairMark(3, [])).toBe(3);
  });
  it('keeps the newest 20 finished pieces per person', async () => { let now = 1000; const kv = new MemKv(); const pro = new ProStudio({ team: studio({}).team, methods: lib, kv: () => kv, now: () => ++now }); for (let i = 0; i < 23; i++) await pro.keep('u', { goal: 'g', who: 'Writer', title: `T${i}`, text: `text ${i}`, note: '' }); const w = await pro.works('u'); expect(w).toHaveLength(20); expect(w[0].title).toBe('T22'); expect((await pro.finished('u', w[0].at))?.text).toBe('text 22'); expect(await pro.finished('v', w[0].at)).toBeUndefined(); });
});

describe('long answers of the free models', () => {
  const p = PROVIDERS.find((x) => x.id === 'openrouter')!; const env = { OPENROUTER_API_KEY: 'k' }; const sse = (parts: any[]) => new Response(new ReadableStream({ start(c) { for (const x of parts) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(x)}\n\n`)); c.enqueue(new TextEncoder().encode('data: [DONE]\n\n')); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } }); const d = (content: string, finish_reason: string | null = null) => ({ choices: [{ delta: { content }, finish_reason }] });
  it('arrive piece by piece, and one that stopped at its length limit goes on where it was', async () => {
    const sent: any[] = []; const a = openAiCompatAdapter(p, p.models[0], env, (async (_u: string, i: any) => { sent.push(JSON.parse(i.body)); return sent.length === 1 ? sse([d('<think>hm</think>The plan begins '), d('with one clear goal', 'length')]) : sse([d('with one clear goal and three steps.', 'stop')]); }) as any); expect(await a.complete({ prompt: 'q', maxMs: 200_000 })).toBe('The plan begins with one clear goal and three steps.'); expect(sent[0].stream).toBe(true); expect(sent[1].messages.at(-2)).toEqual({ role: 'assistant', content: 'The plan begins with one clear goal' });
    const quick: any[] = []; const b = openAiCompatAdapter(p, p.models[0], env, (async (_u: string, i: any) => { quick.push(JSON.parse(i.body)); return new Response(JSON.stringify({ choices: [{ message: { content: 'hi' } }] }), { headers: { 'content-type': 'application/json' } }); }) as any); expect(await b.complete({ prompt: 'q', maxMs: 20_000 })).toBe('hi'); expect(quick[0].stream).toBeUndefined(); expect(joinParts('abc', 'def')).toBe('abcdef');
  });
  it('an error in the middle of the stream lets the next model take over', async () => { const a = openAiCompatAdapter(p, p.models[0], env, (async () => sse([d('Half'), { error: { message: 'upstream overloaded' } }])) as any); await expect(a.complete({ prompt: 'q', maxMs: 200_000 })).rejects.toThrow(/upstream overloaded/); });
});

describe('Gemini and long work', () => {
  const chunks = (list: any[]) => (async function* () { for (const x of list) yield x; })(); const c = (text: string, finishReason?: string) => ({ text, candidates: [{ finishReason }] });
  it('writes piece by piece, thinks less, and goes on when it reached its limit', async () => {
    const { geminiAdapter } = await import('./runtime'); const sent: any[] = []; const ai = { models: { generateContent: async () => ({ text: 'short' }), generateContentStream: async (q: any) => { sent.push(q); return sent.length === 1 ? chunks([c('The first half '), c('of the plan', 'MAX_TOKENS')]) : chunks([c(' and the second half.', 'STOP')]); } } }; const a = geminiAdapter(() => ai, 'gemini-3.8-flash', 3);
    expect(await a.complete({ prompt: 'q', maxMs: 200_000, think: 'low', temperature: 0.5 })).toBe('The first half of the plan and the second half.'); expect(sent[0].config).toMatchObject({ temperature: 0.5, thinkingConfig: { thinkingLevel: 'LOW' } }); expect(sent[1].contents.at(-2)).toEqual({ role: 'model', parts: [{ text: 'The first half of the plan' }] }); expect(await a.complete({ prompt: 'q', maxMs: 20_000 })).toBe('short');
  });
  it('a refused thinking setting is left out; an overloaded service lets the next one work', async () => {
    const { geminiAdapter } = await import('./runtime'); let n = 0; const ai = { models: { generateContentStream: async (q: any) => { n++; if (q.config.thinkingConfig) throw Object.assign(new Error('thinking level is not supported'), { status: 400 }); return chunks([c('ok', 'STOP')]); } } }; expect(await geminiAdapter(() => ai, 'gemini-3.5-flash', 3).complete({ prompt: 'q', maxMs: 200_000, think: 'low' })).toBe('ok'); expect(n).toBe(2);
    const busy = { models: { generateContentStream: async () => { throw Object.assign(new Error('The model is overloaded'), { status: 503 }); } } }; await expect(geminiAdapter(() => busy, 'gemini-3.8-flash', 3).complete({ prompt: 'q', maxMs: 200_000 })).rejects.toBeInstanceOf(ModelBusy);
  });
  it('a model that is still thinking counts as working, and its thoughts stay out of the text', async () => {
    const { geminiAdapter } = await import('./runtime'); let c: any; const ai = { models: { generateContentStream: async (q: any) => { c = q.config; return (async function* () { yield { candidates: [{ content: { parts: [{ text: 'hm', thought: true }] } }] }; yield { text: 'the code', candidates: [{ content: { parts: [{ text: 'the code' }] }, finishReason: 'STOP' }] }; })(); } } };
    expect(await geminiAdapter(() => ai, 'gemini-helium', 3).complete({ prompt: 'q', think: 'medium', maxMs: 200_000 })).toBe('the code'); expect(c.thinkingConfig).toEqual({ thinkingLevel: 'MEDIUM', includeThoughts: true });
  });
  it('one incomplete entry of a list does not cost the whole answer', () => {
    const schema = { type: 'array', maxItems: 2, items: { type: 'object', required: ['a'], properties: { a: { type: 'string', maxLength: 4 } } } } as any; expect(shorten(schema, [{ a: 'x' }, { b: 1 }, { a: 'longer' }, { a: 'z' }])).toEqual([{ a: 'x' }, { a: 'lon…' }]); expect(validate(schema, shorten(schema, [{ b: 1 }]))).toHaveLength(1);
  });
  it('a short step thinks shortly too, goes on without that setting when it is refused, and an empty answer says why', async () => {
    const { geminiAdapter } = await import('./runtime'); const sent: any[] = []; const ai = (answer: (c: any) => any) => ({ models: { generateContent: async (q: any) => { sent.push(q.config.thinkingConfig?.thinkingLevel ?? null); return answer(q.config); } } });
    expect(await geminiAdapter(() => ai(() => ({ text: 'ok' })), 'gemini-helium', 3).complete({ prompt: 'q', think: 'low', maxMs: 40_000 })).toBe('ok'); expect(sent).toEqual(['LOW']);
    expect(await geminiAdapter(() => ai((c) => { if (c.thinkingConfig) throw Object.assign(new Error('Thinking level is not supported'), { status: 400 }); return { text: 'plain' }; }), 'gemini-3.6-flash', 3).complete({ prompt: 'q', think: 'low', maxMs: 40_000 })).toBe('plain'); expect(sent).toEqual(['LOW', 'LOW', null]);
    await expect(geminiAdapter(() => ai(() => ({ text: '', candidates: [{ finishReason: 'MAX_TOKENS' }] })), 'gemini-helium', 3).complete({ prompt: 'q', maxMs: 40_000 })).rejects.toThrow(/MAX_TOKENS/);
  });
});
