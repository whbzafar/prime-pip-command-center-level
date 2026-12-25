import { describe, expect, it } from 'vitest';
import { Operator } from './operator';
import { buildTools, type OperatorHelpers } from './operatorRoutes';
import { agentById, chooseAgent, GROUPS, MEMBER_AGENTS, TEAM } from './team';
import { methods } from './methods';
import { EXPERTS, OWNER_ONLY } from '../../../src/utils/primeTeamList';
import { teamTools, type TeamHelpers } from './teamTools';
import { cleanTrades, queryTrades } from './tradeQuery';
import { linksOf } from './safeFetch';
import { aboutIt, cleanSymbol, reopenSearch, webSearch } from './teamData';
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
  it('has an expert for every field; each has methods that really exist and a free licence', () => {
    const e = TEAM.filter((a) => a.expert); expect(e.length).toBe(17); expect(new Set(TEAM.map((a) => a.id)).size).toBe(TEAM.length); for (const g of GROUPS) expect(TEAM.some((a) => a.group === g), g).toBe(true);
    for (const a of e) { expect(a.expert!.methods.length).toBeGreaterThan(0); for (const m of a.expert!.methods) expect(methods().get(m), `${a.id}: ${m}`).toBeTruthy(); expect(a.basedOn.licence).toBe('MIT'); }
  });
  it('the names in chat and voice are the real team, and members get everybody except the three owner agents', () => { expect(Object.keys(EXPERTS).sort()).toEqual([...MEMBER_AGENTS].sort()); expect([...Object.keys(EXPERTS), ...Object.keys(OWNER_ONLY)].sort()).toEqual(TEAM.map((a) => a.id).sort()); });
  it('chooses the right one without asking a model', () => {
    const cases: [string, string][] = [['Write a 90-day plan to grow my YouTube channel to 5000 subscribers', 'marketer'], ['mera CV bana do bank ki job ke liye', 'writer'], ['Is this rental contract risky? The tenant pays', 'contracts'], ['Write a python script that joins csv files', 'engineer'], ['PPSC exam ki tayyari karwao', 'teacher'], ['Translate this message into Urdu', 'translator'], ['Give me both sides on XAUUSD for this week', 'analyst'], ['Test: buy gold on H1 when EMA 20 crosses above EMA 50', 'tester'], ['Is it true that gold always rises when the dollar falls?', 'checker'], ['Should I quit my job and trade full time?', 'adviser'], ['Write a one-page briefing for gold traders: what did the US Federal Reserve decide in December, and how did gold react? Name your sources.', 'researcher'], ['My MT5 says no connection', 'helper'], ['Write a 60 second short script about gold', 'script'], ['Make a budget in Excel for my academy', 'numbers'], ['A ball is thrown at 20 m/s at 35 degrees, how far?', 'scientist'], ['Check this code for bugs: function a(){', 'codecheck'], ['Business plan for selling shoes online', 'business'], ['Write my trading plan for a 500 dollar account', 'tradeplan'], ['Explain quantum entanglement simply', 'teacher']];
    for (const [q, want] of cases) expect(chooseAgent(q).id, q).toBe(want); expect(MEMBER_AGENTS).toContain(chooseAgent('organise my files', MEMBER_AGENTS).id);
  });
  it('ten agents work with real tools, a finishing check and an open-source method with a permissive licence', () => {
    const t = tools(); const T = TEAM.filter((a) => !a.expert); expect(T).toHaveLength(10);
    for (const a of T) { for (const n of a.tools) expect(t[n], `${a.id}:${n}`).toBeTruthy(); expect(a.check).toBeTypeOf('function'); expect(a.unmet!.length).toBeGreaterThan(20); expect(['MIT', 'Apache-2.0']).toContain(a.basedOn.licence); expect(a.basedOn.url).toMatch(/^https:/); }
  });
  it('an expert works in his own way, reports each stage, and a teammate\'s long text is passed on whole, not typed again', async () => {
    const long = `# Plan\n${'Step with real content. '.repeat(200)}END-OF-TEXT`; const who = { ...agentById('writer')!, work: async (x: any) => { x.say('Understood the task', 'a plan'); x.say('Reviewed', '6.0 of 10'); return { answer: long, note: 'Reviewed and improved: 6.0 → 8.0 of 10.' }; } };
    const op = engine(script([])); const r = op.start('u', 'Write a plan', {}, { role: who }); await op.finished('u', r.id); const e = op.get('u', r.id); expect(e).toMatchObject({ status: 'done', answer: long, note: 'Reviewed and improved: 6.0 → 8.0 of 10.' }); expect(e.steps.filter((s) => s.kind === 'work').map((s) => s.text)).toEqual(['Understood the task: a plan', 'Reviewed: 6.0 of 10']);
    const memo: any = { approved: true }; let file = ''; const shared = buildTools({ ...basic, saveDocument: async (_u: string, _t: string, md: string) => { file = md; return { id: 'd', name: 'd.pdf', bytes: 1 }; } } as any, 'u', {}); const t = teamTools({ ...helpers(), operator: () => op, role: () => who }, 'u', {}, memo, shared);
    const said = String(await t.ask_teammate.run({ who: 'writer', task: 'Write the plan' }, ctx)); expect(said).toMatch(/Writer answered \(Reviewed and improved/); expect(said).toMatch(/\{\{WORK 1\}\}/); await t.make_document.run({ title: 'Plan', markdown: '{{WORK 1}}', format: 'pdf' }, ctx); expect(file).toBe(long);
  });
  it('a finished answer is reviewed once more; a version that breaks the agent\'s own check is not taken', async () => {
    const run = async (text: string) => { const op = engine(script([act('read_url', { url: 'https://a.com/1' }), act('read_url', { url: 'https://b.com/2' }), fin('Gold rose 2% https://a.com/1 https://b.com/2')])); let seen = ''; const r = op.start('u', 'Why did gold rise?', {}, { role: { ...agentById('researcher')!, lift: async (x) => { seen = x.evidence; return { text, note: 'Reviewed.' }; } } }); await op.finished('u', r.id); return { e: op.get('u', r.id), seen }; };
    const good = await run('Better: 2% https://a.com/1 https://b.com/2'); expect(good.e.answer).toMatch(/^Better/); expect(good.e.note).toBe('Reviewed.'); expect(good.seen).toMatch(/Gold rose 2% on Tuesday/); const bad = await run('No links any more'); expect(bad.e.answer).toMatch(/^Gold rose 2%/); expect(bad.e.note).toBeNull();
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
    reopenSearch();     const ai = { models: { generateContent: async () => ({ text: 'sum', candidates: [{ groundingMetadata: { groundingChunks: [{ web: { title: 'A', uri: 'https://a.com' } }, { web: { uri: 'http://no' } }] } }] }) } }; expect(await webSearch(ai, 'gold')).toEqual({ via: 'Google Search', summary: 'sum', results: [{ title: 'A', url: 'https://a.com' }] });
    let url = ''; const f = (async (u: string) => { if (/firecrawl/.test(u)) return new Response('', { status: 429 }); url = u; return new Response(JSON.stringify({ articles: [{ url: 'https://n.com/1', title: 'N', seendate: '20261224T010000Z' }] })); }) as any; expect((await webSearch(null, 'gold (price)', undefined, f)).results).toEqual([{ title: 'N', url: 'https://n.com/1', date: '20261224' }]); expect(decodeURIComponent(url)).not.toMatch(/\(price\)/);
    await expect(webSearch(null, 'x y', undefined, (async () => new Response('Your query was too short')) as any)).rejects.toThrow(/did not accept/);
  });
  it('goes to the free search without a key when Google refuses, and does not ask a refusing way again and again', async () => {
    reopenSearch(); let google = 0; const ai = { models: { generateContent: async () => { google++; throw Object.assign(new Error('grounding is not available'), { status: 400 }); } } }; let sent: any;
    const f = (async (u: string, i: any) => { if (!/firecrawl/.test(u)) throw new Error('not reached'); sent = { headers: i.headers, body: JSON.parse(i.body) }; return new Response(JSON.stringify({ success: true, data: { web: [{ url: 'https://fed.gov/a', title: 'FOMC statement', description: 'The Committee decided' }, { url: 'http://plain', title: 'no' }], news: [{ url: 'https://news.com/b', title: 'Gold jumps', snippet: 'after the Fed', date: '2 weeks ago' }, { url: 'https://fed.gov/a', title: 'again' }] } })); }) as any;
    const r = await webSearch(ai, 'Fed decision gold', undefined, f); expect(r.results).toEqual([{ title: 'FOMC statement', url: 'https://fed.gov/a', text: 'The Committee decided' }, { title: 'Gold jumps', url: 'https://news.com/b', date: '2 weeks ago', text: 'after the Fed' }]);
    expect(sent.headers.Authorization).toBeUndefined(); expect(sent.body).toMatchObject({ query: 'Fed decision gold', sources: ['web', 'news'] }); expect(google).toBe(2); await webSearch(ai, 'Fed decision gold', undefined, f); expect(google).toBe(2);
  });
  it('leaves out encyclopedia pages that only share a year with the question', async () => {
    reopenSearch(); const q = 'Federal Reserve December 2026 FOMC decision statement'; expect(aboutIt(q, '2026 Delaney Hall hunger strike and protests')).toBe(false); expect(aboutIt(q, 'The Federal Open Market Committee (FOMC) of the Federal Reserve')).toBe(true); expect(aboutIt('2026', 'anything')).toBe(true);
    const f = (async (u: string) => (/wikipedia/.test(u) ? new Response(JSON.stringify({ query: { search: [{ title: '2026 Delaney Hall hunger strike and protests', snippet: 'in <b>December</b> 2026' }, { title: 'Federal Open Market Committee', snippet: 'a committee within the <b>Federal</b> <b>Reserve</b>' }] } })) : new Response(/gdelt/.test(u) ? '{}' : '', { status: /gdelt/.test(u) ? 200 : 500 }))) as any;
    expect((await webSearch(null, q, undefined, f)).results.map((x) => x.title)).toEqual(['Federal Open Market Committee']); reopenSearch();
  });
});
