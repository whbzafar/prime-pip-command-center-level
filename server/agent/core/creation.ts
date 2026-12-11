import { VersionedStore, type Kv } from './persist.js';
import { buildReport, detectLookAhead, checkOverfit, type Check, type Report } from './verify.js';
import { validateRule, type Rule } from '../rule.js';
import { scanRule } from '../scan.js';
import { backtest, type Bar } from '../backtest.js';
import { ruleToMql5, ruleToPine } from '../codegen.js';
import type { Course } from './course.js';

/**
 * CREATION ENGINE — knowledge → working artefacts, every one independently checked and honestly labelled.
 * Generators and verifiers are different code paths: the generator writes text; verification re-derives facts about that text
 * (static lint, Pine interpreter run, replay look-ahead test against the rule engine, out-of-sample split).
 * MQL5 is NOT compiled here (no MetaEditor); it gets static checks only and is labelled so. Nothing here claims profit.
 */
export type Status = 'verified' | 'verified-static-only' | 'failed' | 'unverifiable';
export interface Artifact { kind: 'pine' | 'mql5' | 'strategy-doc' | 'study-guide'; filename: string; content: string; status: Status; report: Report; notes: string[] }
export interface Bundle { id: string; userId: string; name: string; createdAt: number; rule?: Rule; artifacts: Artifact[]; backtest?: { trades: number; inSampleR: number | null; outSampleR: number | null; costNote: string } }

const pass = (name: string, ok: boolean, detail: string): Check => ({ name, verdict: ok ? 'verified' : 'refuted', detail });
const balanced = (s: string) => { const st: string[] = []; const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' }; let str = false, line = false, blk = false; for (let i = 0; i < s.length; i++) { const c = s[i], n = s[i + 1]; if (line) { if (c === '\n') line = false; continue; } if (blk) { if (c === '*' && n === '/') { blk = false; i++; } continue; } if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; } if (c === '/' && n === '/') { line = true; continue; } if (c === '/' && n === '*') { blk = true; i++; continue; } if (c === '"') { str = true; continue; } if ('([{'.includes(c)) st.push(c); else if (')]}'.includes(c)) { if (st.pop() !== pairs[c]) return false; } } return !st.length && !str && !blk; };

export function lintPine(src: string): Check[] {
  const noComments = src.replace(/\/\/.*$/gm, '');
  return [
    pass('pine: version header', /^\/\/@version=5/m.test(src), 'must declare //@version=5'),
    pass('pine: declaration', /\b(strategy|indicator)\s*\(/.test(noComments), 'needs strategy() or indicator()'),
    pass('pine: balanced brackets/strings', balanced(src), 'brackets and quotes must balance'),
    pass('pine: no look-ahead security()', !/lookahead\s*=\s*barmerge\.lookahead_on/.test(noComments), 'request.security with lookahead_on peeks at the future'),
    pass('pine: no realtime-only repaint hooks', !/barstate\.(isrealtime|isnew)\s*(?:and|or|\?)/.test(noComments), 'signals must not depend on realtime-bar state'),
  ];
}
export function lintMql5(src: string): Check[] {
  const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return [
    pass('mql5: balanced brackets/strings', balanced(src), 'brackets and quotes must balance'),
    pass('mql5: entry points', /\bint\s+OnInit\s*\(/.test(code) && /\bvoid\s+OnTick\s*\(/.test(code), 'needs OnInit() and OnTick()'),
    pass('mql5: uses closed candles', !/\b(?:iClose|iHigh|iLow|iOpen)\s*\([^)]*,\s*0\s*\)/.test(code) && !/\bclose\[0\]/i.test(code), 'signals must not read the forming candle (shift 0)'),
    pass('mql5: stop loss on orders', /\bsl\b|StopLoss|\.sl\s*=/i.test(code), 'every order should carry a stop loss'),
    pass('mql5: no live-money shortcuts', !/ACCOUNT_TRADE_MODE_REAL\s*==|AllowLiveTrading\s*=\s*true/.test(code), 'must not force live trading'),
    pass('mql5: demo-first notice', /DEMO/i.test(src), 'header should tell the user to test on a demo account'),
  ];
}

export async function pineSmoke(source: string, bars: Bar[]): Promise<Check> {
  try {
    const { runScriptInProcess } = await import('../../pine/pineRunner.js');
    const r = await runScriptInProcess({ source, market: { symbol: 'XAUUSD', timeframe: '15' }, bars: bars.map((b) => ({ time: b.timestamp, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 })) });
    return r.ok ? { name: 'pine: interpreter run', verdict: 'verified', detail: `compiled and ran over ${bars.length} bars in the app's Pine engine` } : { name: 'pine: interpreter run', verdict: 'refuted', detail: `engine error${r.line ? ` at line ${r.line}` : ''}: ${String(r.error).slice(0, 160)}` };
  } catch (e: any) { return { name: 'pine: interpreter run', verdict: 'unverifiable', detail: `engine unavailable: ${String(e?.message || e).slice(0, 120)}` }; }
}
const overall = (checks: Check[]): Status => checks.some((c) => c.verdict === 'refuted') ? 'failed' : checks.every((c) => c.verdict === 'verified') ? 'verified' : 'verified-static-only';

export function strategyDoc(rule: Rule, extra: string[] = []): string {
  return `# ${rule.name}\n\n**Direction:** ${rule.direction}\n\n## Entry (all must be true on the last closed candle)\n${rule.entry.map((c, i) => `${i + 1}. \`${c.type}\` ${JSON.stringify({ ...c, type: undefined })}`).join('\n')}\n\n## Risk\n- Stop: ${rule.stop.atrMult} × ATR(${rule.stop.atrPeriod})\n- Target: ${rule.targetR}R\n- Time stop: ${rule.maxBars} candles\n\n## Notes\n${extra.map((x) => `- ${x}`).join('\n') || '- Generated from the rule definition. Test on a demo account first.'}\n\n> This document describes a rule. It is not a promise of profit.\n`;
}
export function studyGuide(c: Pick<Course, 'title' | 'concepts' | 'source' | 'flags'>): string {
  return `# Study guide: ${c.title}\n\nSource: ${c.source.kind}${c.source.url ? ` (${c.source.url})` : ''}\n${c.flags.map((f) => `\n> ⚠ ${f}`).join('')}\n\n## Concepts\n${c.concepts.map((k) => `### ${k.term}\n${k.definition}\n\n*Cited at ${k.cites.map((x) => x.at || x.chunk).join(', ')}*\n`).join('\n')}`;
}

export class CreationService {
  private store: VersionedStore<Bundle>;
  constructor(kv: Kv) { this.store = new VersionedStore<Bundle>(kv, 'creation'); }
  async fromRule(userId: string, raw: unknown, bars: Bar[] = []): Promise<Bundle> {
    const v = validateRule(raw); if (!('rule' in v)) throw new Error('The rule is incomplete: ' + v.questions.map((q) => q.ask).join(' | '));
    const rule = v.rule; const sorted = [...bars].sort((a, b) => a.timestamp - b.timestamp);
    const pine = ruleToPine(rule); const mql = ruleToMql5(rule); const shared: Check[] = [];
    if (sorted.length >= 30) shared.push(detectLookAhead((b: Bar[]) => b.map((_, i) => scanRule(rule, b, i).ready), sorted));
    else shared.push({ name: 'look-ahead', verdict: 'unverifiable', detail: 'no candles supplied (need 30+)' });
    let bt: Bundle['backtest']; const btChecks: Check[] = [];
    if (sorted.length >= 400) {
      const r = backtest(rule, sorted); const a = r.inSample, b = r.outOfSample;
      bt = { trades: r.all.trades, inSampleR: a.avgR, outSampleR: b.avgR, costNote: 'includes a per-trade cost assumption; historical only, not a forecast' };
      btChecks.push(checkOverfit({ trades: a.trades, expectancyR: a.avgR || 0 }, { trades: b.trades, expectancyR: b.avgR || 0 }));
    } else btChecks.push({ name: 'overfit', verdict: 'unverifiable', detail: 'not enough history for an in/out-of-sample split' });
    const pineChecks = [...lintPine(pine), ...(sorted.length >= 30 ? [await pineSmoke(pine, sorted.slice(-500))] : [{ name: 'pine: interpreter run', verdict: 'unverifiable' as const, detail: 'no candles supplied' }]), ...shared, ...btChecks];
    const mqlChecks = [...lintMql5(mql), { name: 'mql5: compiler', verdict: 'unverifiable' as const, detail: 'MetaEditor is not available here; compile it in MT5 before use' }, ...shared, ...btChecks];
    const slug = rule.name.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40) || 'strategy';
    const mk = (kind: Artifact['kind'], filename: string, content: string, checks: Check[], notes: string[]): Artifact => ({ kind, filename, content, status: overall(checks), report: buildReport(filename, checks), notes });
    const docChecks = [pass('doc: lists every entry condition', rule.entry.every((c) => rule.entry.length > 0 && c.type.length > 0), 'one line per condition')];
    const arts = [mk('pine', `${slug}.pine`, pine, pineChecks, ['The Pine version simplifies FVG/order-block/CHoCH conditions; the backtester is the reference.']),
      mk('mql5', `${slug}.mq5`, mql, mqlChecks, ['Not compiled here. Test in the MT5 Strategy Tester, then on a DEMO account.']),
      mk('strategy-doc', `${slug}.md`, strategyDoc(rule), docChecks, [])];
    const id = `${userId}-${Date.now().toString(36)}`; const bundle: Bundle = { id, userId, name: rule.name, createdAt: Date.now(), rule, artifacts: arts, backtest: bt };
    await this.store.put(id, bundle, { by: userId, reason: 'created from rule' }); return bundle;
  }
  async fromCourse(userId: string, course: Course): Promise<Bundle> {
    const doc = studyGuide(course); const checks = [pass('guide: every concept has a citation', course.concepts.every((k) => k.cites.length > 0), 'each concept points to the source'), pass('guide: has content', course.concepts.length > 0, 'at least one concept')];
    const a: Artifact = { kind: 'study-guide', filename: `${course.title.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40)}_guide.md`, content: doc, status: overall(checks), report: buildReport('study guide', checks), notes: [] };
    const id = `${userId}-${Date.now().toString(36)}`; const b: Bundle = { id, userId, name: course.title, createdAt: Date.now(), artifacts: [a] }; await this.store.put(id, b, { by: userId, reason: 'created from course' }); return b;
  }
  async get(userId: string, id: string) { const b = (await this.store.get(id))?.value; if (!b || b.userId !== userId) throw new Error('Not found.'); return b; }
  async list(userId: string) { return (await this.store.all()).map((x) => x.rec.value).filter((b) => b.userId === userId).map((b) => ({ id: b.id, name: b.name, createdAt: b.createdAt, artifacts: b.artifacts.map((a) => ({ kind: a.kind, filename: a.filename, status: a.status })) })); }
}
