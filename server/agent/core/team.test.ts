import { describe, expect, it } from 'vitest';
import { Operator } from './operator';
import { buildTools, type OperatorHelpers } from './operatorRoutes';
import { agentById, TEAM } from './team';
import { teamTools, type TeamHelpers } from './teamTools';
import { cleanTrades, queryTrades } from './tradeQuery';
import { linksOf } from './safeFetch';
import { cleanSymbol, webSearch } from './teamData';
import { TEMPLATES } from './strategyTemplates';

const page = (body: string) => async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from(body), truncated: false });
const net = { resolve: async () => [{ address: '93.184.216.34', family: 4 }], get: page('<title>Gold</title><p>Gold rose 2% on Tuesday.</p><a href="/more?x=1#top">Read more</a><a href="http://old.example/x">old</a>') as any };
const saved: string[] = [];
const helpers = (over: Partial<TeamHelpers> = {}): Omit<TeamHelpers, 'operator'> => ({
  router: () => ({ route: async (q: any) => ({ text: /risk manager/.test(q.system) ? 'No clear edge.' : /buying/.test(q.system) ? 'Buy case' : 'Sell case', model: /buying/.test(q.system) ? 'a' : 'b' }) }) as any, ai: () => null,
  saveCode: async (_u, name, code) => { saved.push(code); return { id: '1', name: `${name}.pine` }; }, news: async () => [{ title: 'Fed holds rates', source: 'X', publishedAt: 1.79e12, impact: 'HIGH', link: 'https://x.com/a' }, { title: 'Gold slips', source: 'Y', publishedAt: 1.79e12, impact: 'LOW', link: 'https://y.com/b' }],
  calendar: async () => [{ utcTimestamp: 1.8e12, currency: 'USD', eventName: 'CPI', importance: 'HIGH' }, { utcTimestamp: 1.8e12, currency: 'JPY', eventName: 'Tankan', importance: 'HIGH' }, { utcTimestamp: 1.8e12, currency: 'USD', eventName: 'Minor', importance: 'LOW' }],
  snapshot: async () => ({ generatedAt: 'now', pairs: [{ symbol: 'XAUUSD', base: 'XAU', quote: 'USD', score: 12, bias: 'BULLISH', confidence: 80, explanation: 'x' }], assets: [{ symbol: 'USD', score: -5, bias: 'NEUTRAL', summary: 's', topDrivers: [] }] }),
  sight: () => ({ links: [{ host: 'data.example.com' }] }), probe: async (h) => ({ h }), models: () => ({}), net, ...over });
const basic = { member: async () => 'u', staffMember: async () => 'u', limited: () => false, fail: () => undefined, router: () => null, modelReady: () => true, sight: () => ({ summary: 'fine' }), saveDocument: async () => ({ id: 'd', name: 'd.md', bytes: 1 }), computer: { devices: async () => [], run: async () => 1 }, net } as unknown as OperatorHelpers;
const tools = (memo: any = {}, over: Partial<TeamHelpers> = {}, op?: Operator) => teamTools({ ...helpers(over), operator: () => op! }, 'u', { system: true, computer: true }, memo, buildTools(basic, 'u', { system: true, computer: true }));
const ctx = { userId: 'u', signal: new AbortController().signal };

/** A model that plays a fixed list of moves. */
const script = (moves: any[]) => { const seen: any[] = []; return { seen, route: async (q: any) => { seen.push(q); return { json: moves.shift() ?? { thought: 'x', final: { answer: 'out of moves' } }, model: 'm' }; } }; };
const act = (tool: string, args: any = {}) => ({ thought: 't', action: { tool, args } }); const fin = (answer: string) => ({ thought: 't', final: { answer } });
function engine(model: any, over: Partial<TeamHelpers> = {}) { const op: Operator = new Operator({ router: () => model, tools: (u, f, run) => { const who = agentById(run.agent)!; const all = teamTools({ ...helpers(over), operator: () => op }, u, f, run.memo, buildTools(basic, u, f)); return who.tools.flatMap((n) => all[n] ?? []); } }); return op; }

describe('the team', () => {
  it('has ten specialists, each with real tools, a finishing check and an open-source method with a permissive licence', () => {
    const t = tools(); expect(TEAM).toHaveLength(10); expect(new Set(TEAM.map((a) => a.id)).size).toBe(10);
    for (const a of TEAM) { for (const n of a.tools) expect(t[n], `${a.id}:${n}`).toBeTruthy(); expect(a.check).toBeTypeOf('function'); expect(a.unmet!.length).toBeGreaterThan(20); expect(['MIT', 'Apache-2.0']).toContain(a.basedOn.licence); expect(a.basedOn.url).toMatch(/^https:/); }
  });
  it('will not let a researcher finish without opening pages and giving links', async () => {
    const m = script([fin('Gold rose.'), act('read_url', { url: 'https://a.com/1' }), act('read_url', { url: 'https://b.com/2' }), fin('Gold rose 2% https://a.com/1 https://b.com/2')]); const op = engine(m);
    const r = op.start('u', 'Why did gold rise?', {}, { role: agentById('researcher')! }); await op.finished('u', r.id); const e = op.get('u', r.id);
    expect(e.status).toBe('done'); expect(e.answer).toMatch(/2% https:/); expect(e.steps.some((s) => /Not finished yet: open at least two/.test(s.text))).toBe(true); expect(e.agent).toEqual({ id: 'researcher', name: 'Researcher' });
    expect(m.seen[0].system).toMatch(/YOUR ROLE: Researcher/); expect(JSON.stringify(e)).not.toMatch(/"full"/);
  });
  it('gives the answer after two refusals, but says what was not checked', async () => {
    const op = engine(script([fin('a'), fin('b'), fin('Gold rose.')])); const r = op.start('u', 'Is it true?', {}, { role: agentById('checker')! }); await op.finished('u', r.id);
    expect(op.get('u', r.id).answer).toBe('Gold rose.\n\nPlease note: evidence from two different sites was not found, so the verdict is not reliable.');
  });
  it('lets the Manager hand work out only after the person approves the plan', async () => {
    const m = script([act('ask_teammate', { who: 'data', task: 'Count the trades' }), act('propose_plan', { steps: [{ who: 'data', task: 'Count the trades' }] }), act('ask_teammate', { who: 'data', task: 'Count the trades' }), /* data agent: */ act('query_trades', {}), fin('You made 2 trades.'), /* manager: */ fin('Total: 2 trades.')]);
    const op = engine(m); const r = op.start('u', 'Review my journal', {}, { role: agentById('manager')!, memo: { trades: cleanTrades([{ d: '2026-12-01', i: 'XAUUSD', pl: 5 }, { d: '2026-12-02', i: 'XAUUSD', pl: -5 }]) } });
    for (let i = 0; i < 100 && op.get('u', r.id).status !== 'awaiting_approval'; i++) await new Promise((d) => setTimeout(d, 5)); expect(op.get('u', r.id).steps.some((s) => /plan approved with propose_plan first/.test(s.text))).toBe(true); expect(op.get('u', r.id).pending?.tool).toBe('propose_plan');
    op.approve('u', r.id, true); await op.finished('u', r.id); const e = op.get('u', r.id); expect(e.answer).toBe('Total: 2 trades.'); expect(e.steps.some((s) => /Trade data analyst answered:\s+You made 2 trades/.test(s.text))).toBe(true);
  });
});

describe('agent tools', () => {
  it('counts trades exactly and warns when there are too few', async () => {
    const trades = cleanTrades([{ d: '2026-12-07', t: '10:00', i: 'xauusd', dir: 'Buy', pl: 100, r: 2 }, { d: '2026-12-08', t: '10:00', i: 'XAUUSD', dir: 'SELL', pl: -50, r: -1 }, { d: '2026-12-09', t: '09:00', i: 'EURUSD', dir: 'BUY', pl: -50, r: -1 }, { d: 'bad', pl: 1e9 }, null]);
    expect(trades).toHaveLength(3); const q = queryTrades(trades, { groupBy: 'weekday' }); expect(q.overall).toMatchObject({ trades: 3, wins: 1, winRatePercent: 33.33, netProfit: 0, averageR: 0, profitFactor: 1, longestLosingStreak: 2, biggestDropFromPeak: 100 }); expect(q.groups.map((g: any) => g.name).sort()).toEqual(['Monday', 'Tuesday', 'Wednesday']); expect(q.warning).toMatch(/too few/);
    expect(queryTrades(trades, { pair: 'xauusd', result: 'loss' }).overall.netProfit).toBe(-50); expect(() => queryTrades(trades, { groupBy: 'x; drop' })).toThrow(/must be one of/); await expect((async () => tools().query_trades.run({}, ctx))()).rejects.toThrow(/no trades yet/);
  });
  it('runs a real backtest, counts versions, and refuses a broken idea', async () => {
    const bars = Array.from({ length: 1200 }, (_, i) => { const c = 2000 + 60 * Math.sin(i / 40) + 8 * Math.sin(i / 5); return { t: i * 3_600_000, o: c - 1, h: c + 4, l: c - 4, c, v: 1 }; }); const memo: any = {}; const t = tools(memo, { data: { bars: async () => ({ bars, source: 'test' }) } });
    const r: any = await t.backtest_strategy.run({ symbol: 'gold', timeframe: '1H', spec: TEMPLATES[0].spec }, ctx); expect(r).toMatchObject({ version: 1, symbol: 'XAUUSD', timeframe: 'h1', candles: 1200, source: 'test' }); expect(r.all.trades).toBeGreaterThan(5); expect(r.warning).toBeTruthy();
    await expect((async () => t.backtest_strategy.run({ symbol: 'gold', timeframe: 'h1', spec: { indicators: [] } }, ctx))()).rejects.toThrow(/errors/); expect(memo.tests).toBe(1);
  });
  it('saves Pine code only when it passes the check', async () => {
    const memo: any = {}; const t = tools(memo); const good: any = await t.write_pine.run({ spec: TEMPLATES[0].spec }, ctx); expect(good.code).toMatch(/@version=6/); const c: any = await t.check_pine.run({ code: good.code }, ctx); expect(c.passed).toBe(true); await t.save_code.run({ name: 'EMA', code: good.code }, ctx); expect(saved).toEqual([good.code]);
    await expect((async () => t.save_code.run({ name: 'Bad', code: '//@version=6\nindicator("x"\nplot(close' }, ctx))()).rejects.toThrow(/not passed/);
  });
  it('lets both sides argue from the evidence and ends with the risk manager', async () => {
    const t = tools(); await expect((async () => t.debate.run({ question: 'q', evidence: 'short' }, ctx))()).rejects.toThrow(/Collect evidence/);
    expect(await t.debate.run({ question: 'Gold?', evidence: 'x'.repeat(120) }, ctx)).toEqual({ buyer: 'Buy case', seller: 'Sell case', riskManager: 'No clear edge.', models: ['a', 'b'] });
  });
  it('filters news and events, tests only services in use, and reads links safely', async () => {
    const t = tools(); expect((await t.news_headlines.run({ about: 'gold' }, ctx) as any).found).toBe(1); expect((await t.calendar_events.run({ currencies: 'usd' }, ctx) as any).map((e: any) => e.event)).toEqual(['CPI']);
    await expect((async () => t.check_service.run({ host: '10.0.0.1' }, ctx))()).rejects.toThrow(/Only services seen/); expect(await t.check_service.run({ host: 'data.example.com' }, ctx)).toEqual({ h: 'data.example.com' });
    expect((await t.page_links.run({ url: 'https://a.com/' }, ctx) as any).links).toEqual([{ text: 'Read more', url: 'https://a.com/more?x=1' }]); expect(linksOf('<a href="javascript:alert(1)">x</a><script><a href="https://evil.com">y</a></script>', new URL('https://a.com'))).toEqual([]);
    expect([cleanSymbol('gold'), cleanSymbol('eur/usd')]).toEqual(['XAUUSD', 'EURUSD']);
  });
  it('searches with Google when it is connected and falls back to the open news index', async () => {
    const ai = { models: { generateContent: async () => ({ text: 'sum', candidates: [{ groundingMetadata: { groundingChunks: [{ web: { title: 'A', uri: 'https://a.com' } }, { web: { uri: 'http://no' } }] } }] }) } }; expect(await webSearch(ai, 'gold')).toEqual({ via: 'Google Search', summary: 'sum', results: [{ title: 'A', url: 'https://a.com' }] });
    let url = ''; const f = (async (u: string) => { url = u; return new Response(JSON.stringify({ articles: [{ url: 'https://n.com/1', title: 'N', seendate: '20261224T010000Z' }] })); }) as any; expect((await webSearch(null, 'gold (price)', undefined, f)).results).toEqual([{ title: 'N', url: 'https://n.com/1', date: '20261224' }]); expect(decodeURIComponent(url)).not.toMatch(/\(price\)/);
    await expect(webSearch(null, 'x y', undefined, (async () => new Response('Your query was too short')) as any)).rejects.toThrow(/did not accept/);
  });
});
