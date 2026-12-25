import { readFileSync } from 'node:fs';
import { watchFreezes, type Freeze } from './freezeWatch.js';
import diagnostics from 'node:diagnostics_channel';
import { AsyncLocalStorage } from 'node:async_hooks';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { freemem, totalmem } from 'node:os';
import type { NextFunction, Request, Response } from 'express';
import { containerMemory } from '../../runtimeMemory.js';

/**
 * PRIME SIGHT — Prime watches the terminal it lives in.
 * The idea comes from Skydive (github.com/skydive-project/skydive, Apache-2.0): a live map of who talks to whom, the flows between them, a history,
 * and following one flow along its path. No Skydive code is used: Skydive watches a whole machine's network as root with its own database, while this
 * watches the app from inside, through Node's own diagnostics channels.
 *
 * It is passive: it sends no request of its own. It keeps counts and times per part and per host name only, never a URL, a query, a body or a user.
 */
export interface Count { n: number; bad: number; cut: number; ms: number; max: number }
export interface Slice { t: number; areas: Record<string, Count>; links: Record<string, Count>; loop: number; cpu: number; freeMb: number; totalMb: number; rssMb: number; /** Share of the processor time the hosting provider kept from this machine, in percent. */ stolen?: number }
export interface Finding { level: 'critical' | 'warning' | 'info'; part: string; what: string; why: string; next: string }
/** One visit as a real screen felt it: time to the main content, slowest reaction to a tap or key, and the section where that happened. */
export interface Visit { t: number; load?: number; tap?: number; screen: string }
export const SLICE_MS = 5 * 60_000;
export const KEEP = 288; // 24 hours
const MAX_KEYS = 80;

const AREAS: [RegExp, string][] = [
  [/^\/api\/(pine|tv|sbt|levels)/, 'SBT and Premium chart'],
  [/^\/api\/(history|candles|chart|dukascopy|quotes?|prices?|market|crypto)/, 'Market data'],
  [/^\/api\/agent/, 'Prime Agent'],
  [/^\/api\/(auth|login|session|me|user)/, 'Sign-in and accounts'],
  [/^\/api\/(macro|fundamental|sentiment|strength|cot)/, 'Fundamentals'],
  [/^\/api\/(calendar|news|breaking)/, 'News and calendar'],
  [/^\/api\/(admin|analytics|evolution|cloud-vault|database)/, 'Owner tools'],
  [/^\/api\/(journal|copilot|pretrade|backtest|quant-edge|radar|shock|correlation|research)/, 'Journal and trade tools'],
  [/^\/api\/(community|chat|hub|signals|announcements?|push|messages|groups|friends|notifications|webrtc)/, 'Community and alerts'],
  [/^\/api\/(mt5|bridge|broker)/, 'MT5'],
  [/^\/api\/(director|motivation|publish|social|voice|finish)/, 'Media and social'],
];
export const areaOf = (path: string) => path.startsWith('/api/') ? AREAS.find(([re]) => re.test(path))?.[1] ?? 'Other features' : 'Website pages';
const HOSTS: [RegExp, string][] = [
  [/tradingview\.com$/, 'TradingView prices'], [/supabase\.(co|in)$/, 'Database'], [/upstash\.io$/, 'Fast storage'],
  [/generativelanguage\.googleapis\.com$|openrouter\.ai$|groq\.com$|cerebras\.ai$|mistral\.ai$/, 'AI models'], [/dukascopy\.com$/, 'Dukascopy prices'],
  [/binance\.|bybit\.com$|hyperliquid\.xyz$|coinbase\.com$/, 'Crypto prices'], [/finance\.yahoo\.com$|fc\.yahoo\.com$/, 'Yahoo prices'], [/stlouisfed\.org$/, 'US economic data'],
];
export const hostLabel = (host: string) => HOSTS.find(([re]) => re.test(host))?.[1] ?? host;
const nameOf = (screen: string) => screen.charAt(0) + screen.slice(1).toLowerCase().replace(/_/g, ' ');
const LOCAL = /^(localhost|127\.|0\.0\.0\.0|\[?::1)/;
const empty = (): Count => ({ n: 0, bad: 0, cut: 0, ms: 0, max: 0 });
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const secs = (ms: number) => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;

export class PrimeSight {
  readonly history: Slice[] = [];
  /** The latest times the server stood still, with the part of the program that was running. */
  readonly freezes: Freeze[] = [];
  freeze(f: Freeze) { this.freezes.push(f); if (this.freezes.length > 30) this.freezes.shift(); console.warn(`[freeze] ${Math.round(f.ms)} ms in ${f.where.join(' < ') || 'unknown'}`); }
  private areas: Record<string, Count> = {};
  private links: Record<string, Count> = {}; // "area>host"
  private since: number;
  constructor(private readonly now: () => number = Date.now, private readonly vitals: () => Omit<Slice, 't' | 'areas' | 'links'> = () => ({ loop: 0, cpu: 0, freeMb: 0, totalMb: 0, rssMb: 0 })) { this.since = now(); }

  private add(into: Record<string, Count>, key: string, ms: number, bad: boolean, cut = false) {
    if (!into[key] && Object.keys(into).length >= MAX_KEYS) return;
    const c = into[key] ??= empty();
    c.n++; if (bad) c.bad++; if (cut) c.cut++; c.ms += ms; c.max = Math.max(c.max, ms);
  }
  private readonly visitLog: Visit[] = [];
  /** Anonymous speed of one visit, sent by the page. Anything implausible is dropped. */
  visit(raw: unknown) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const ms = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined);
    const load = ms(r.load, 120_000), tap = ms(r.tap, 60_000); if (load === undefined && tap === undefined) return;
    this.visitLog.push({ t: this.now(), load, tap, screen: typeof r.screen === 'string' && /^[A-Z0-9_]{2,40}$/.test(r.screen) ? r.screen : 'OTHER' });
    if (this.visitLog.length > 500) this.visitLog.shift();
  }
  /** Three of four visits in the past day were at least this fast (Google's usual measure). */
  visitors() {
    const recent = this.visitLog.filter(v => v.t > this.now() - 86_400_000);
    const p75 = (v: number[]) => (v.length ? Math.round([...v].sort((a, b) => a - b)[Math.ceil(v.length * 0.75) - 1]) : null);
    const by = new Map<string, number[]>(); for (const v of recent) if (v.tap !== undefined) by.set(v.screen, [...(by.get(v.screen) ?? []), v.tap]);
    const screens = [...by].map(([screen, taps]) => ({ screen, visits: taps.length, tapMs: p75(taps)! })).sort((a, b) => b.tapMs - a.tapMs);
    return { visits: recent.length, loadMs: p75(recent.flatMap(v => v.load ?? [])), tapMs: p75(recent.flatMap(v => v.tap ?? [])), screens: screens.slice(0, 6) };
  }

  /** `cut` = the visitor gave up before any answer was sent. */
  request(area: string, ms: number, status: number, cut = false) { this.add(this.areas, area, ms, status >= 500, cut); }
  outbound(area: string, host: string, ms: number, ok: boolean) {
    const h = host.toLowerCase().replace(/:\d+$/, '');
    if (!h || LOCAL.test(h) || h.length > 120) return;
    this.add(this.links, `${area}>${h}`, ms, !ok);
  }
  roll() {
    this.history.push({ t: this.now(), areas: this.areas, links: this.links, ...this.vitals() });
    while (this.history.length > KEEP) this.history.shift();
    this.areas = {}; this.links = {}; this.since = this.now();
  }

  /** The last closed slice plus what has arrived since: roughly the past 5 to 10 minutes. */
  private recent() {
    const last = this.history[this.history.length - 1];
    const merge = (a: Record<string, Count> = {}, b: Record<string, Count>) => {
      const out: Record<string, Count> = {};
      for (const src of [a, b]) for (const [k, c] of Object.entries(src)) { const o = out[k] ??= empty(); o.n += c.n; o.bad += c.bad; o.cut += c.cut; o.ms += c.ms; o.max = Math.max(o.max, c.max); }
      return out;
    };
    return { areas: merge(last?.areas, this.areas), links: merge(last?.links, this.links), vitals: last ?? null };
  }

  /** Follow the path of a request: this part of the terminal, then every outside service it waited for, slowest first. */
  trace(area: string) {
    const { areas, links } = this.recent();
    const steps = Object.entries(links).filter(([k]) => k.startsWith(`${area}>`)).map(([k, c]) => ({ host: k.slice(area.length + 1), label: hostLabel(k.slice(area.length + 1)), calls: c.n, failed: c.bad, avgMs: Math.round(c.ms / c.n), maxMs: Math.round(c.max) })).sort((a, b) => b.avgMs - a.avgMs);
    const a = areas[area];
    return { area, requests: a?.n ?? 0, avgMs: a ? Math.round(a.ms / a.n) : 0, steps };
  }

  findings(): Finding[] {
    const { areas, links, vitals } = this.recent(); const out: Finding[] = [];
    const past = this.history.slice(0, -1);
    const overloaded = !!vitals && vitals.loop > 400; const stuck = this.freezes.filter((f) => f.where.length && f.at > this.now() - 20 * 60_000).sort((a, b) => b.ms - a.ms)[0];
    if (vitals && overloaded) out.push({ level: vitals.loop > 1500 ? 'critical' : 'warning', part: 'Server', what: `The server paused for up to ${secs(vitals.loop)} at a time.`, why: `${stuck ? `It was busy with: ${stuck.where.join(', called by ')}.` : 'One heavy job blocks every other request while it runs.'} Processor use was ${vitals.cpu}% of one core.${(vitals.stolen ?? 0) >= 15 ? ` The hosting provider held back ${vitals.stolen}% of the processor time, so everything takes longer than it should.` : ''}`, next: 'Move heavy jobs (video, music, PDF, scans) off this server, or use a stronger one.' });
    if (vitals?.totalMb && vitals.freeMb / vitals.totalMb < 0.12) out.push({ level: vitals.freeMb / vitals.totalMb < 0.05 ? 'critical' : 'warning', part: 'Server', what: `Only ${Math.round(vitals.freeMb)} MB of ${Math.round(vitals.totalMb)} MB memory is free.`, why: 'When memory runs out the server slows down sharply or restarts.', next: 'Avoid media jobs now; a server with more memory is the lasting fix.' });
    const hosts: Record<string, Count & { users: Set<string> }> = {};
    for (const [k, c] of Object.entries(links)) { const i = k.indexOf('>'); const h = hosts[k.slice(i + 1)] ??= { ...empty(), users: new Set() }; h.n += c.n; h.bad += c.bad; h.ms += c.ms; h.users.add(k.slice(0, i)); }
    for (const [host, c] of Object.entries(hosts)) {
      if (c.n < 4) continue; const used = [...c.users].join(', '); const name = hostLabel(host);
      if (pct(c.bad, c.n) >= 25) out.push({ level: pct(c.bad, c.n) >= 60 ? 'critical' : 'warning', part: name, what: `${c.bad} of ${c.n} calls to ${name} failed.`, why: `Used by: ${used}.`, next: overloaded ? 'Fix the server overload first: calls also fail when the server is too busy to read the answer.' : 'The outside service is refusing or not answering. Prime can diagnose the exact reason.' });
      else if (c.ms / c.n > 4000) out.push({ level: 'warning', part: name, what: `${name} is slow: ${secs(c.ms / c.n)} on average.`, why: `Used by: ${used}.`, next: 'Keep recent answers in memory so people do not wait for it.' });
    }
    for (const [area, c] of Object.entries(areas)) {
      if (c.n < 4) continue; const avg = c.ms / c.n;
      const usual = median(past.map(s => s.areas[area]).filter(a => a && a.n >= 4).map(a => a.ms / a.n));
      const slowest = this.trace(area).steps[0];
      const cause = overloaded ? 'The whole server is overloaded.' : slowest && slowest.avgMs > avg * 0.4 ? `Most of the wait is for ${slowest.label} (${secs(slowest.avgMs)}).` : 'The wait is inside this server, not at an outside service.';
      if (pct(c.cut, c.n) >= 20) out.push({ level: 'critical', part: area, what: `${c.cut} of ${c.n} requests got no answer before the visitor gave up.`, why: cause, next: 'This is what people see as a frozen page.' });
      else if (pct(c.bad, c.n) >= 10) out.push({ level: 'warning', part: area, what: `${c.bad} of ${c.n} requests ended in a server error.`, why: cause, next: 'Check the server log for this part.' });
      else if (avg > 2500 || (usual && past.length >= 12 && avg > 600 && avg > usual * 3)) out.push({ level: 'warning', part: area, what: `Answers take ${secs(avg)} on average${usual ? ` (usually ${secs(usual)})` : ''}.`, why: cause, next: slowest && !overloaded ? `Follow the path: ${area} → ${slowest.label}.` : 'Reduce the work done per request.' });
    }
    const seen = this.visitors();
    if (seen.visits >= 8 && seen.loadMs !== null && seen.loadMs > 4000) out.push({ level: 'warning', part: 'First screen', what: `The first screen takes ${secs(seen.loadMs)} or longer for one visitor in four.`, why: `Measured on ${seen.visits} real visits in the past day.`, next: 'Load less before the first screen, or speed up the first answers of the server.' });
    for (const s of seen.screens) if (s.visits >= 5 && s.tapMs > 500) out.push({ level: 'warning', part: nameOf(s.screen), what: `Taps take ${secs(s.tapMs)} or longer to react for one visitor in four.`, why: `Measured on ${s.visits} real visits in the past day. The visitor's own device is busy, not the server.`, next: 'Make this section do less work at once.' });
    const rank = { critical: 0, warning: 1, info: 2 }; return out.sort((a, b) => rank[a.level] - rank[b.level]).slice(0, 12);
  }

  report() {
    const { areas, links, vitals } = this.recent(); const findings = this.findings(); const requests = Object.values(areas).reduce((s, c) => s + c.n, 0);
    const node = (c: Count) => ({ calls: c.n, failed: c.bad, unanswered: c.cut, avgMs: Math.round(c.ms / c.n), maxMs: Math.round(c.max) });
    const ready = !!vitals;
    return {
      ready, watchingSince: this.history[0]?.t ?? this.since,
      summary: !ready ? 'Prime started watching a few minutes ago. The first full picture is ready within 5 minutes.' : findings.length ? `${findings.length} thing${findings.length > 1 ? 's need' : ' needs'} attention. Most important: ${findings[0].part}. ${findings[0].what}` : requests ? 'Everything Prime can see is answering normally.' : 'No visitor traffic in the last few minutes, so there is nothing to judge.',
      findings, visitors: this.visitors(), freezes: this.freezes.slice(-12).reverse(),
      server: vitals && { pauseMs: vitals.loop, cpuPercent: vitals.cpu, heldBackPercent: vitals.stolen ?? 0, freeMb: Math.round(vitals.freeMb), totalMb: Math.round(vitals.totalMb), usedByAppMb: Math.round(vitals.rssMb) },
      areas: Object.entries(areas).map(([name, c]) => ({ name, ...node(c) })).sort((a, b) => b.calls - a.calls),
      links: Object.entries(links).map(([k, c]) => { const i = k.indexOf('>'); const host = k.slice(i + 1); return { from: k.slice(0, i), host, label: hostLabel(host), ...node(c) }; }).sort((a, b) => b.calls - a.calls),
      history: this.history.map(s => { const all = Object.values(s.areas); const n = all.reduce((x, c) => x + c.n, 0); return { t: s.t, requests: n, avgMs: n ? Math.round(all.reduce((x, c) => x + c.ms, 0) / n) : 0, failed: all.reduce((x, c) => x + c.bad + c.cut, 0), pauseMs: s.loop, freeMb: Math.round(s.freeMb) }; }),
    };
  }
}

const flow = new AsyncLocalStorage<string>();
const BACKGROUND = 'Background jobs';
const loop = monitorEventLoopDelay({ resolution: 50 });
let cpuMark = process.cpuUsage(); let cpuAt = Date.now();
/** Time stolen from this virtual machine and all processor time so far, from the system's own counters. */
const cpuClock = (): [number, number] | null => { try { const v = readFileSync('/proc/stat', 'utf8').split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number); return v.length === 8 && v.every(Number.isFinite) ? [v[7], v.reduce((a, b) => a + b, 0)] : null; } catch { return null; } };
export const stolenShare = (a: [number, number] | null, b: [number, number] | null) => (a && b && b[1] > a[1] ? Math.round((100 * (b[0] - a[0])) / (b[1] - a[1])) : 0);
let clockMark = cpuClock();
export const primeSight = new PrimeSight(Date.now, () => {
  const cpu = process.cpuUsage(cpuMark); const wall = Math.max(1, Date.now() - cpuAt); cpuMark = process.cpuUsage(); cpuAt = Date.now();
  const clock = cpuClock(); const stolen = stolenShare(clockMark, clock); clockMark = clock;
  const max = Math.round(loop.max / 1e6); loop.reset(); const box = containerMemory();
  return { loop: Number.isFinite(max) ? Math.max(0, max - 50) : 0, cpu: Math.round((cpu.user + cpu.system) / 10 / wall), freeMb: box?.free ?? freemem() / 2 ** 20, totalMb: box?.limit ?? totalmem() / 2 ** 20, rssMb: process.memoryUsage.rss() / 2 ** 20, stolen };
});

/** First middleware: names the part of the terminal, times its first byte, and marks everything it causes. */
export function sightMiddleware(sight = primeSight) {
  return (req: Request, res: Response, next: NextFunction) => {
    const path = req.path; if (path.startsWith('/api/health') || path.startsWith('/api/agent/core/sight')) return next();
    const area = areaOf(path); const t0 = performance.now(); let first = 0;
    const writeHead = res.writeHead; res.writeHead = function (this: Response, ...args: any[]) { first ||= performance.now(); return (writeHead as any).apply(this, args); } as any;
    res.once('close', () => sight.request(area, (first || performance.now()) - t0, first ? res.statusCode : 0, !first));
    flow.run(area, next);
  };
}

let watching = false;
/** PPFX_SIGHT=0 switches it off. Listeners only read; they never add handlers to a request, so error behaviour is unchanged. */
export function startSight(sight = primeSight) {
  if (watching || process.env.PPFX_SIGHT === '0') return () => undefined; watching = true; loop.enable(); if (process.env.PPFX_FREEZE_WATCH !== '0') watchFreezes((f) => sight.freeze(f), Number(process.env.PPFX_FREEZE_MS) || 3000);
  const open = new WeakMap<object, { t: number; area: string; host: string }>();
  const hostOf = (origin: unknown) => { try { return new URL(String(origin)).hostname; } catch { return ''; } };
  const begin = (request: object, host: string) => { open.set(request, { t: performance.now(), area: flow.getStore() ?? BACKGROUND, host }); };
  const end = (request: object, ok: boolean) => { const o = open.get(request); if (!o) return; open.delete(request); sight.outbound(o.area, o.host, performance.now() - o.t, ok); };
  const subs: [string, (m: any) => void][] = [
    ['undici:request:create', m => begin(m.request, hostOf(m.request.origin))],
    ['undici:request:headers', m => end(m.request, m.response.statusCode < 500 && m.response.statusCode !== 429)],
    ['undici:request:error', m => end(m.request, false)],
    ['http.client.request.start', m => {
      const r = m.request; begin(r, String(r.host || ''));
      // Checked on the request's own 'close', which also covers price sockets (an upgrade never "finishes").
      r.once('close', () => end(r, !r.errored && (!r.res || (r.res.statusCode < 500 && r.res.statusCode !== 429))));
    }],
  ];
  for (const [name, fn] of subs) diagnostics.subscribe(name, fn);
  const timer = setInterval(() => sight.roll(), SLICE_MS); timer.unref?.();
  return () => { clearInterval(timer); loop.disable(); for (const [name, fn] of subs) diagnostics.unsubscribe(name, fn); watching = false; };
}
